<?php
/* A página pedida, em Markdown, para assistentes de IA (29/12/2026).

   Chamado por ../.htaccess em dois casos: quando o pedido traz "Accept: text/markdown", e no endereço
   <página>/index.md, anunciado no cabeçalho Link de cada página. Converte o HTML publicado na hora, então o
   texto e os números são sempre os da página; não há cópia para manter. Quem abre no navegador recebe o HTML. */

const MD_BASE = 'https://realestate.liveandlearnbrazil.com';

function md_atender(): void {
    header('Vary: Accept');
    header('X-Content-Type-Options: nosniff');
    header('Access-Control-Allow-Origin: *');
    $arq = md_arquivo((string) ($_GET['p'] ?? ''));
    if ($arq === null) {
        http_response_code(404);
        header('Content-Type: text/markdown; charset=utf-8');
        header('X-Robots-Tag: noindex');
        echo "# 404\n\nPage not found. Site index: " . MD_BASE . "/llms.txt\n";
        return;
    }
    $md = class_exists('DOMDocument') ? md_pagina((string) file_get_contents($arq)) : '';
    if ($md === '') {   // sem a extensão DOM, ou página sem <main>: o índice do site, que já é Markdown
        header('X-Robots-Tag: noindex');
        $md = (string) file_get_contents(dirname(__DIR__) . '/llms.txt');
    }
    header('Content-Type: text/markdown; charset=utf-8');
    header('Cache-Control: no-cache');
    /* o endereço oficial é o da página: os buscadores não indexam a versão em Markdown em separado */
    header('Link: <' . MD_BASE . '/' . $_GET['p'] . '>; rel="canonical", </llms.txt>; rel="describedby"; type="text/plain"');
    echo $md;
}

/** O index.html da página, ou null. Só pastas públicas, sem "..", e nada das áreas privadas. */
function md_arquivo(string $p): ?string {
    if (!preg_match('~^(?:[a-z0-9-]+/)*$~D', $p)) return null;
    if (preg_match('~^(?:en/)?(?:api|matchmaking|vitrine|dashboard|dados|assets)/~', $p)) return null;
    $arq = dirname(__DIR__) . '/' . $p . 'index.html';
    return is_file($arq) ? $arq : null;
}

function md_pagina(string $html): string {
    /* o leitor de HTML da libxml se perde com "</" dentro de script: sai antes */
    $html = preg_replace('~<(script|style|svg|template)\b[^>]*>.*?</\1\s*>~is', '', $html) ?? '';
    if ($html === '') return '';
    $doc = new DOMDocument();
    $antes = libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?>' . $html, LIBXML_NONET | LIBXML_COMPACT);
    libxml_clear_errors();
    libxml_use_internal_errors($antes);
    $x = new DOMXPath($doc);
    $main = $x->query('//main')->item(0) ?? $x->query('//body')->item(0);   // o radar não tem <main>
    if (!$main) return '';
    $um = fn($q) => trim((string) $x->evaluate("string($q)"));
    $lingua = str_starts_with($um('//html/@lang'), 'en') ? 'en' : 'pt';
    $canonica = $um('//link[@rel="canonical"]/@href');
    $cab = ['title' => $um('//title'), 'description' => $um('//meta[@name="description"]/@content'), 'url' => $canonica,
            'lang' => $um('//html/@lang'), 'author' => $um('//meta[@name="author"]/@content')];
    $md = "---\n";
    foreach ($cab as $k => $v) if ($v !== '') $md .= "$k: " . json_encode(md_espacos($v), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
    $md .= "---\n\n";
    if (!$x->query('.//h1', $main)->length) $md .= '# ' . md_espacos($cab['title']) . "\n\n";
    $corpo = md_bloco($main, ['lg' => $lingua, 'url' => $canonica ?: MD_BASE . '/']);
    $corpo = preg_replace('/\) ([,.;:!?)])/', ')$1', $corpo);
    $corpo = trim(preg_replace("/\n{3,}/", "\n\n", preg_replace("/[ \t]+\n/", "\n", $corpo)));
    if (strlen($corpo) < 400) $corpo .= "\n\n" . ($lingua === 'en' ? 'The content of this page is drawn in the browser: ' : 'O conteúdo desta página é montado no navegador: ') . "<$canonica>";
    return "$md$corpo\n";
}

function md_espacos(string $s): string { return trim(preg_replace('/[\s\x{00A0}]+/u', ' ', $s) ?? $s); }

/** O que não é texto da página: botões, campos, desenhos, o que está escondido e o texto na outra língua. */
function md_pula(DOMNode $n, array $c): bool {
    if ($n instanceof DOMComment || $n instanceof DOMProcessingInstruction) return true;
    if (!$n instanceof DOMElement) return false;
    if (in_array($n->tagName, ['script', 'style', 'svg', 'template', 'noscript', 'button', 'input', 'select', 'textarea', 'canvas', 'iframe', 'dialog', 'video', 'audio'], true)) return true;
    if ($n->hasAttribute('hidden') || $n->getAttribute('aria-hidden') === 'true' || preg_match('/display:\s*none/i', $n->getAttribute('style'))) return true;
    $classes = preg_split('/\s+/', $n->getAttribute('class'));
    if (in_array($c['lg'] === 'en' ? 'so-pt' : 'so-en', $classes, true)) return true;
    /* rótulos com duas versões: fica a de tela larga, e "O que isso quer dizer" sem o "Fechar" */
    return (bool) array_intersect(['so-estreito', 'fecha'], $classes);
}

const MD_BLOCOS = ['address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'dt', 'dd', 'fieldset', 'figure', 'figcaption', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'section', 'summary', 'table', 'ul'];

function md_tem_bloco(DOMNode $n): bool {
    foreach ($n->childNodes as $f) if ($f instanceof DOMElement && (in_array($f->tagName, MD_BLOCOS, true) || md_tem_bloco($f))) return true;
    return false;
}

function md_bloco(DOMNode $n, array $c): string {
    $out = '';
    $linha = '';
    $fecha = function () use (&$out, &$linha) { $t = md_espacos($linha); if ($t !== '') $out .= "\n\n$t\n\n"; $linha = ''; };
    foreach ($n->childNodes as $f) {
        if (md_pula($f, $c)) continue;
        if (!$f instanceof DOMElement || (!in_array($f->tagName, MD_BLOCOS, true) && !md_tem_bloco($f))) { $linha .= md_linha($f, $c); continue; }
        $fecha();
        $tag = $f->tagName;
        if (preg_match('/^h([1-6])$/', $tag, $m)) {
            $t = md_espacos(md_filhos($f, $c));
            if ($t !== '') $out .= "\n\n" . str_repeat('#', (int) $m[1]) . " $t\n\n";
        } elseif ($tag === 'ul' || $tag === 'ol') {
            $out .= "\n\n" . md_lista($f, $c) . "\n\n";
        } elseif ($tag === 'table') {
            $out .= "\n\n" . md_tabela($f, $c) . "\n\n";
        } elseif ($tag === 'hr') {
            $out .= "\n\n---\n\n";
        } elseif ($tag === 'blockquote') {
            $t = trim(preg_replace("/\n{3,}/", "\n\n", md_bloco($f, $c)));
            if ($t !== '') $out .= "\n\n> " . str_replace("\n", "\n> ", $t) . "\n\n";
        } else {
            $out .= "\n\n" . md_bloco($f, $c) . "\n\n";
            /* cartão inteiro clicável: o endereço vai na linha de baixo */
            $h = $tag === 'a' ? $f->getAttribute('href') : '';
            if ($h !== '' && $h[0] !== '#') $out .= '<' . md_endereco($h, $c['url']) . ">\n\n";
        }
    }
    $fecha();
    return $out;
}

function md_filhos(DOMNode $n, array $c): string { $t = ''; foreach ($n->childNodes as $f) $t .= md_linha($f, $c); return $t; }

function md_linha(DOMNode $n, array $c): string {
    if ($n instanceof DOMText) return $n->nodeValue;
    if (!$n instanceof DOMElement || md_pula($n, $c)) return '';
    $t = md_filhos($n, $c);
    switch ($n->tagName) {
        case 'br': return ' ';
        case 'img':
            return '';
        case 'a':
            $r = md_espacos($t);
            $h = $n->getAttribute('href');
            if ($r === '' || $h === '' || $h[0] === '#' || preg_match('/^javascript:/i', $h)) return $t;
            return " [$r](" . md_endereco($h, $c['url']) . ') ';
        case 'b': case 'strong':
            $r = md_espacos($t);
            return $r === '' ? $t : (preg_match('/^\s/u', $t) ? ' ' : '') . "**$r**" . (preg_match('/\s$/u', $t) ? ' ' : '');
        default:
            if ($n->previousSibling instanceof DOMText && preg_match('/[.:;]$/', $n->previousSibling->nodeValue)) $t = " $t";
            /* pedaços vizinhos sem espaço no HTML (<span>a</span><span>b</span>) não podem colar */
            return in_array($n->tagName, ['span', 'time', 'small', 'label'], true) && $n->nextSibling instanceof DOMElement ? "$t " : $t;
    }
}

function md_lista(DOMElement $l, array $c): string {
    $out = '';
    $i = 0;
    foreach ($l->childNodes as $li) {
        if (!$li instanceof DOMElement || $li->tagName !== 'li' || md_pula($li, $c)) continue;
        $t = trim(preg_replace("/\n{2,}/", "\n", md_tem_bloco($li) ? md_bloco($li, $c) : md_espacos(md_filhos($li, $c))));
        if ($t === '') continue;
        $i++;
        $out .= ($l->tagName === 'ol' ? "$i. " : '- ') . str_replace("\n", "\n  ", $t) . "\n";
    }
    return $out;
}

function md_tabela(DOMElement $t, array $c): string {
    $linhas = [];
    $legenda = '';
    $notas = '';
    foreach ($t->getElementsByTagName('caption') as $cap) $legenda = md_espacos(md_filhos($cap, $c));
    foreach ($t->getElementsByTagName('tr') as $tr) {
        $cel = [];
        foreach ($tr->childNodes as $td)
            if ($td instanceof DOMElement && ($td->tagName === 'td' || $td->tagName === 'th')) $cel[] = str_replace('|', '\|', md_espacos(md_filhos($td, $c)));
        if (implode('', $cel) === '') continue;
        if (count($cel) === 1 && $linhas) $notas .= "\n\n$cel[0]"; else $linhas[] = $cel;   // linha de fonte, no pé da tabela
    }
    if (!$linhas) return '';
    $larg = max(array_map('count', $linhas));
    $f = fn($l) => '| ' . implode(' | ', array_pad($l, $larg, '')) . ' |';
    return ($legenda !== '' ? "**$legenda**\n\n" : '') . $f($linhas[0]) . "\n|" . str_repeat(' --- |', $larg) . "\n" . implode("\n", array_map($f, array_slice($linhas, 1))) . $notas;
}

/** Endereço completo a partir do href e da URL da página. */
function md_endereco(string $h, string $base): string {
    if (preg_match('~^[a-z][a-z0-9+.-]*:~i', $h)) return $h;
    if (str_starts_with($h, '//')) return "https:$h";
    if ($h[0] === '/') return MD_BASE . $h;
    $p = (string) parse_url($base, PHP_URL_PATH);
    if ($h[0] === '?') return MD_BASE . $p . $h;
    $partes = explode('/', trim(substr($p, 0, (int) strrpos($p, '/')), '/'));
    [$cam, $resto] = preg_match('~^([^?#]*)(.*)$~s', $h, $m) ? [$m[1], $m[2]] : [$h, ''];
    foreach (explode('/', $cam) as $s) { if ($s === '..') array_pop($partes); elseif ($s !== '.') $partes[] = $s; }
    return MD_BASE . '/' . ltrim(implode('/', $partes), '/') . $resto;
}

/* no fim: as constantes de cima precisam existir antes de atender */
if (!defined('MD_SEM_HTTP')) md_atender();
