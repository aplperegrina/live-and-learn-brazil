<?php
/* Leitura gratuita do imóvel (página predio/, 22/12/2026)

   GET  → {"ok":true,"total":5,"restam":3,"volta":"28/12"}: vagas da semana (segunda a domingo, hora de São Paulo).
   POST multipart tipo=leitura → pedido da leitura: nome, email, endereco (rua e número), consentimento e idioma;
        opcionais: unidade, area, ano (aproximado), obs (conservação e reformas), audio, whatsapp e papel; site (campo-isca).
        Desde 24/12/2026 não pede IPTU nem matrícula. Ocupa uma das 5 vagas da semana.
   POST multipart tipo=bairro → endereço da cidade ainda não coberto: endereco e email. Não ocupa vaga.

   O pedido chega à Andrea por e-mail, com o áudio anexado, se houver. O áudio fica em <pasta privada>/leituras/<id>/
   e o pedido em leituras.csv, fora da pasta pública; os dois são apagados sozinhos depois de 90 dias. Sem e-mail enviado, a vaga volta e a pessoa vê o erro:
   ninguém recebe a promessa de 24 horas sem que a Andrea tenha sido avisada.

   LGPD: só entra com a autorização marcada; os dados servem só para a leitura; o endereço IP não é guardado
   (só um hash da semana, para limitar abusos). */
date_default_timezone_set('America/Sao_Paulo');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const VAGAS = 5;
const PARA = 'reception@liveandlearnbrazil.com';
const DIAS_GUARDA = 90;

function sai(int $codigo, array $j): void { http_response_code($codigo); echo json_encode($j, JSON_UNESCAPED_UNICODE); exit; }

$DIR = getenv('MM_DADOS') ? dirname(getenv('MM_DADOS')) : dirname(__DIR__, 3) . '/_dados_boletins';
if (!is_dir($DIR) && !@mkdir($DIR, 0750, true)) { $DIR = __DIR__ . '/../_dados'; }
if (!is_dir($DIR)) { mkdir($DIR, 0750, true); }
if (!file_exists("$DIR/.htaccess")) { file_put_contents("$DIR/.htaccess", "Require all denied\n"); }

$SEMANA = date('o-\WW');
$VOLTA = (new DateTime('next monday'))->format('d/m');

/* lê e grava o contador da semana com o arquivo travado: dois pedidos ao mesmo tempo não pegam a mesma vaga */
function vagas(callable $muda) {
  global $DIR, $SEMANA;
  $fp = fopen("$DIR/leituras-vagas.json", 'c+');
  if (!$fp) sai(500, ['ok' => false, 'erro' => 'servidor']);
  flock($fp, LOCK_EX);
  $v = json_decode(stream_get_contents($fp) ?: '{}', true) ?: [];
  if (($v['semana'] ?? '') !== $SEMANA) $v = ['semana' => $SEMANA, 'n' => 0, 'ip' => [], 'ipb' => []];
  $r = $muda($v);
  ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($v)); fflush($fp); flock($fp, LOCK_UN); fclose($fp);
  return $r;
}
$estado = function () use ($VOLTA) {
  $n = vagas(function (&$v) { return $v['n']; });
  return ['total' => VAGAS, 'restam' => max(0, VAGAS - $n), 'volta' => $VOLTA];
};

function apaga(string $pasta): void { foreach (glob("$pasta/*") ?: [] as $a) @unlink($a); @rmdir($pasta); }
/* a cada visita à página, apaga os documentos com mais de 90 dias (a data está no nome da pasta) */
foreach (glob("$DIR/leituras/*", GLOB_ONLYDIR) ?: [] as $p) {
  if (preg_match('/^(\d{8})-\d{6}-[0-9a-f]{8}$/', basename($p), $m) && $m[1] < date('Ymd', time() - DIAS_GUARDA * 86400)) apaga($p);
}

/* os pedidos anotados seguem o mesmo prazo: a primeira coluna é a data */
foreach (['leituras.csv', 'leituras-bairro.csv'] as $arq) {
  $f = is_file("$DIR/$arq") ? fopen("$DIR/$arq", 'r+') : false; if (!$f) continue;
  if (flock($f, LOCK_EX)) {
    $corte = date('Y-m-d H:i', time() - DIAS_GUARDA * 86400); $fica = []; $sai = 0;
    while (($l = fgetcsv($f)) !== false) { if (preg_match('/^\d{4}-\d\d-\d\d /', (string)$l[0]) && $l[0] < $corte) $sai++; else $fica[] = $l; }
    if ($sai) { rewind($f); ftruncate($f, 0); foreach ($fica as $l) fputcsv($f, $l); }
    flock($f, LOCK_UN);
  }
  fclose($f);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') sai(200, ['ok' => true] + $estado());
if ($_SERVER['REQUEST_METHOD'] !== 'POST') sai(405, ['ok' => false, 'erro' => 'metodo']);
if (!$_POST && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) sai(413, ['ok' => false, 'erro' => 'tamanho']);
if (!empty($_POST['site'])) sai(200, ['ok' => true]);   /* robô: o campo escondido veio preenchido */

$linha = fn($s, $n) => trim(mb_substr(preg_replace('/[\x00-\x1F\x7F]+/', ' ', strip_tags((string)$s)), 0, $n));
$texto = fn($s, $n) => trim(mb_substr(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/', '', str_replace("\r", '', (string)$s)), 0, $n));
$post = fn($k) => is_string($_POST[$k] ?? null) ? $_POST[$k] : '';
/* no CSV, texto que começa com = + - @ viraria fórmula ao abrir na planilha */
$celula = fn($s) => preg_match('/^[=+\-@]/', $s) ? "'" . $s : $s;

$email = $linha($post('email'), 120);
$endereco = $linha($post('endereco'), 160);
$idioma = $post('idioma') === 'en' ? 'en' : 'pt';
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) sai(400, ['ok' => false, 'erro' => 'email']);
$ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . "|$SEMANA|leitura|lnl");

/** Manda o e-mail à Andrea, com ou sem anexos. $anexos: [[nome, tipo, caminho], ...] */
function manda(string $assunto, string $corpo, string $responder, array $anexos = []): bool {
  $cab = "From: noreply@liveandlearnbrazil.com\r\nReply-To: $responder\r\nMIME-Version: 1.0\r\n";
  $assunto = '=?UTF-8?B?' . base64_encode($assunto) . '?=';
  if (!$anexos) return @mail(PARA, $assunto, $corpo, $cab . 'Content-Type: text/plain; charset=utf-8');
  $b = 'lnl' . bin2hex(random_bytes(12));
  $m = "--$b\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($corpo));
  foreach ($anexos as [$nome, $tipo, $cam]) {
    $m .= "--$b\r\nContent-Type: $tipo; name=\"$nome\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=\"$nome\"\r\n\r\n" . chunk_split(base64_encode(file_get_contents($cam)));
  }
  return @mail(PARA, $assunto, $m . "--$b--\r\n", $cab . "Content-Type: multipart/mixed; boundary=\"$b\"");
}
function anota(string $arq, array $cab, array $l): void {
  $f = fopen($arq, 'a'); if (!$f) return;
  flock($f, LOCK_EX);
  clearstatcache(true, $arq);
  if (!filesize($arq)) fputcsv($f, $cab);
  fputcsv($f, $l); flock($f, LOCK_UN); fclose($f);
}

/* ---------------------------------------------------------------- endereço da cidade ainda não coberto */
if ($post('tipo') === 'bairro') {
  if ($endereco === '') sai(400, ['ok' => false, 'erro' => 'dados']);
  $n = vagas(function (&$v) use ($ip) { return $v['ipb'][$ip] = ($v['ipb'][$ip] ?? 0) + 1; });
  if ($n > 6) sai(429, ['ok' => false, 'erro' => 'limite']);
  if (!manda("Endereço não coberto: $endereco", "Pedido de leitura das vendas de um endereço ainda não coberto no site.\n\nEndereço: $endereco\nE-mail: $email\nIdioma: $idioma\n\nA página prometeu enviar por e-mail uma leitura das vendas no condomínio e no bairro, com informações sobre negócios imobiliários no bairro.\n", $email)) sai(502, ['ok' => false, 'erro' => 'envio']);
  anota("$DIR/leituras-bairro.csv", ['data', 'endereco', 'email', 'idioma'], [date('Y-m-d H:i'), $celula($endereco), $celula($email), $idioma]);
  sai(200, ['ok' => true]);
}
if ($post('tipo') !== 'leitura') sai(400, ['ok' => false, 'erro' => 'tipo']);

/* ---------------------------------------------------------------- leitura gratuita */
$nome = $linha($post('nome'), 80);
$whats = $linha($post('whatsapp'), 40);
$obs = $texto($post('obs'), 4000);
$unidade = $linha($post('unidade'), 60);
$area = $linha($post('area'), 40);
$ano = $linha($post('ano'), 40);
$PAPEIS = ['mora' => 'proprietário e mora', 'aluga' => 'proprietário e aluga', 'carteira' => 'tem este e outros imóveis', 'vender' => 'quer vender', 'inquilino' => 'inquilino', 'comprar' => 'pesquisa para comprar', 'corretor' => 'corretor de imóveis'];
$papel = $PAPEIS[$post('papel')] ?? '';
if ($nome === '') sai(400, ['ok' => false, 'erro' => 'nome']);
if ($endereco === '') sai(400, ['ok' => false, 'erro' => 'endereco']);
if ($post('consentimento') !== '1') sai(400, ['ok' => false, 'erro' => 'consentimento']);

$SOM = ['audio/webm' => 'webm', 'video/webm' => 'webm', 'audio/ogg' => 'ogg', 'application/ogg' => 'ogg', 'video/ogg' => 'ogg', 'audio/mpeg' => 'mp3', 'audio/mp4' => 'm4a', 'audio/x-m4a' => 'm4a', 'video/mp4' => 'm4a', 'audio/aac' => 'aac', 'audio/x-hx-aac-adts' => 'aac', 'audio/wav' => 'wav', 'audio/x-wav' => 'wav', 'audio/amr' => 'amr', 'audio/3gpp' => '3gp', 'video/3gpp' => '3gp'];
$fi = new finfo(FILEINFO_MIME_TYPE);
$recebidos = [];
foreach (['audio' => $SOM] as $campo => $tipos) {
  $a = $_FILES[$campo] ?? null;
  $falta = !$a || is_array($a['error']) || $a['error'] === UPLOAD_ERR_NO_FILE;
  if ($falta) continue;
  if (in_array($a['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || $a['size'] > 16 * 1048576) sai(413, ['ok' => false, 'erro' => 'tamanho', 'campo' => $campo]);
  if ($a['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($a['tmp_name'])) sai(500, ['ok' => false, 'erro' => 'servidor']);
  /* o tipo vem do conteúdo do arquivo, não do nome que a pessoa mandou */
  $tipo = $fi->file($a['tmp_name']) ?: '';
  if (!isset($tipos[$tipo]) || !$a['size']) sai(415, ['ok' => false, 'erro' => 'formato', 'campo' => $campo]);
  $tipo = str_replace(['video/', 'application/'], 'audio/', $tipo);
  $recebidos[] = ["$campo." . $tipos[$fi->file($a['tmp_name'])], $tipo, $a['tmp_name'], $a['size']];
}

/* reserva a vaga antes de gravar e devolve se algo falhar */
$res = vagas(function (&$v) use ($ip) {
  if ($v['n'] >= VAGAS) return 'cheia';
  if (($v['ip'][$ip] ?? 0) >= 3) return 'limite';
  $v['n']++; $v['ip'][$ip] = ($v['ip'][$ip] ?? 0) + 1;
  return $v['n'];
});
if ($res === 'cheia') sai(409, ['ok' => false, 'erro' => 'cheia'] + $estado());
if ($res === 'limite') sai(429, ['ok' => false, 'erro' => 'limite']);
$devolve = function () use ($ip) { vagas(function (&$v) use ($ip) { $v['n'] = max(0, $v['n'] - 1); $v['ip'][$ip] = max(0, ($v['ip'][$ip] ?? 1) - 1); }); };

$id = date('Ymd-His') . '-' . bin2hex(random_bytes(4));
$pasta = "$DIR/leituras/$id";
$anexos = []; $total = 0;
$ok = !$recebidos || @mkdir($pasta, 0750, true);
foreach ($ok ? $recebidos : [] as [$n, $t, $tmp, $tam]) {
  if (!move_uploaded_file($tmp, "$pasta/$n")) { $ok = false; break; }
  @chmod("$pasta/$n", 0640);
  $anexos[] = [$n, $t, "$pasta/$n"]; $total += $tam;
}
if (!$ok) { apaga($pasta); $devolve(); sai(500, ['ok' => false, 'erro' => 'servidor']); }

$prazo = (new DateTime('+24 hours'))->format('d/m \à\s H:i');
$corpo = "Pedido de leitura gratuita ($res de " . VAGAS . " nesta semana).\nPrazo prometido: até $prazo.\n\nNome: $nome\nE-mail: $email\nWhatsApp: " . ($whats ?: 'não informou') . "\n"
  . "\nEndereço do imóvel: $endereco\nApartamento e torre: " . ($unidade ?: 'não informou') . "\nÁrea privativa: " . ($area ?: 'não informou') . "\nAno aproximado do prédio ou da casa: " . ($ano ?: 'não informou') . "\n" . ($papel !== '' ? "Neste condomínio: $papel\n" : '') . "Idioma: $idioma\n\nConservação e reformas:\n" . ($obs !== '' ? $obs : '(não escreveu)') . "\n";
$lista = implode(', ', array_column($anexos, 0)) ?: 'nenhum';
/* acima de 15 MB muitos servidores de e-mail recusam: vai o aviso, e os arquivos ficam na pasta privada */
$foi = $total <= 15 * 1048576 && manda("Leitura gratuita: $nome", $corpo . "\nAnexos: $lista\nCódigo: $id\n", $email, $anexos);
if (!$foi && $anexos) $foi = manda("Leitura gratuita: $nome (arquivos no servidor)", $corpo . "\nOs arquivos não couberam no e-mail ($lista). Eles estão no servidor, na pasta privada _dados_boletins/leituras/$id.\n", $email);
if (!$foi) { apaga($pasta); $devolve(); sai(502, ['ok' => false, 'erro' => 'envio']); }

anota("$DIR/leituras.csv", ['data', 'codigo', 'nome', 'email', 'whatsapp', 'endereco', 'papel', 'idioma', 'arquivos', 'consentimento'],
  [date('Y-m-d H:i'), $id, $celula($nome), $celula($email), $celula($whats), $celula($endereco . ($unidade !== '' ? " · $unidade" : '')), $papel, $idioma, $lista, 'sim ' . date('Y-m-d H:i')]);

sai(200, ['ok' => true] + $estado());
