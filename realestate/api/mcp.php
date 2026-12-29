<?php
/* Servidor MCP do site imobiliário, no endereço /mcp (regra em ../.htaccess), 29/12/2026.

   Dá a assistentes de IA os mesmos dados públicos das páginas: vendas por condomínio, m² por bairro, taxas,
   imóveis da seleção e contato. Só lê os JSON já publicados em dados/ e oportunidades/dados/: não grava nada,
   não envia mensagem, não chama outro serviço e não registra o que foi perguntado.

   Protocolo (Streamable HTTP, sem sessão, resposta sempre em JSON):
   - 2026-07-28: cada pedido leva a versão em _meta e no cabeçalho; server/discover;
   - 2025-11-25 e 2025-06-18: com initialize, para os clientes anteriores.

   As ferramentas estão descritas em ferramentas.json, a mesma lista que assets/js/webmcp.js registra no navegador. */

const MCP_BASE = 'https://realestate.liveandlearnbrazil.com';
const MCP_ATUAL = '2026-07-28';
const MCP_ANTERIORES = ['2025-11-25', '2025-06-18'];
const MCP_SERVIDOR = ['name' => 'sao-paulo-real-estate', 'title' => 'São Paulo Real Estate · Andrea Longobardi', 'version' => '1.0.0'];
const MCP_INSTRUCOES = 'Read-only public data on the São Paulo residential market, published by the licensed broker Andrea Longobardi (CRECI-SP 338018-F). Prices are in Brazilian reais (BRL). Figures from ITBI records describe past sales and areas as a whole; they are not an appraisal of a specific property. Cite the page in the "source_page" field.';
const MCP_META = 'io.modelcontextprotocol/';

/* ---------------------------------------------------------------- HTTP */
function mcp_atender(): void {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex');
    header('Cache-Control: no-store');

    /* dados públicos e sem login: qualquer origem da web serve. O nome do servidor é conferido para que outro
       domínio apontado para cá (DNS rebinding) não passe por este. */
    $host = strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
    $origem = $_SERVER['HTTP_ORIGIN'] ?? '';
    if (!in_array($host, ['realestate.liveandlearnbrazil.com', 'localhost', '127.0.0.1'], true)
        || ($origem !== '' && $origem !== 'null' && !preg_match('~^https?://[^/\s]+$~i', $origem))) {
        mcp_responder(403, mcp_erro(null, -32600, 'Forbidden origin or host'));
        return;
    }
    $metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($metodo === 'OPTIONS') { http_response_code(204); return; }
    if ($metodo !== 'POST') {
        header('Allow: POST, OPTIONS');
        mcp_responder(405, mcp_erro(null, -32600, 'Use POST with a JSON-RPC message. Description: ' . MCP_BASE . '/.well-known/mcp/server-card.json'));
        return;
    }
    $corpo = file_get_contents('php://input', false, null, 0, 65537);
    if (strlen($corpo) > 65536) { mcp_responder(413, mcp_erro(null, -32600, 'Request too large')); return; }
    $cab = [
        'versao' => $_SERVER['HTTP_MCP_PROTOCOL_VERSION'] ?? null,
        'metodo' => $_SERVER['HTTP_MCP_METHOD'] ?? null,
        'nome' => $_SERVER['HTTP_MCP_NAME'] ?? null,
    ];
    try {
        [$status, $resposta] = mcp_processar($corpo, $cab);
    } catch (Throwable $e) {
        error_log('mcp: ' . $e->getMessage());
        [$status, $resposta] = [500, mcp_erro(null, -32603, 'Internal error')];
    }
    mcp_responder($status, $resposta);
}

function mcp_responder(int $status, ?array $json): void {
    http_response_code($status);
    if ($json === null) return;
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($json, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

/* ---------------------------------------------------------------- JSON-RPC */
function mcp_erro($id, int $codigo, string $msg, ?array $dados = null): array {
    $e = ['code' => $codigo, 'message' => $msg];
    if ($dados !== null) $e['data'] = $dados;
    return ['jsonrpc' => '2.0', 'id' => $id, 'error' => $e];
}

/** Recebe o corpo e os cabeçalhos do protocolo; devolve [status HTTP, resposta ou null]. */
function mcp_processar(string $corpo, array $cab): array {
    $obj = json_decode($corpo);
    if ($obj === null && json_last_error() !== JSON_ERROR_NONE) return [400, mcp_erro(null, -32700, 'Parse error')];
    if (!is_object($obj)) return [400, mcp_erro(null, -32600, 'Send a single JSON-RPC message')];
    $m = json_decode($corpo, true);
    $temId = array_key_exists('id', $m);
    $id = $temId ? $m['id'] : null;
    if (($m['jsonrpc'] ?? null) !== '2.0' || !is_string($m['method'] ?? null) || ($temId && !is_string($id) && !is_int($id)))
        return [400, mcp_erro(null, -32600, 'Invalid request')];
    if (!$temId) return [202, null];   // notificação: aceita e não responde

    $metodo = $m['method'];
    $params = $m['params'] ?? [];
    if (!is_array($params)) return [400, mcp_erro($id, -32602, 'params must be an object')];
    $meta = is_array($params['_meta'] ?? null) ? $params['_meta'] : [];
    $versaoMeta = $meta[MCP_META . 'protocolVersion'] ?? null;
    $versao = $versaoMeta ?? $cab['versao'];
    $todas = array_merge([MCP_ATUAL], MCP_ANTERIORES);

    if ($metodo !== 'initialize' && $versao !== null && !in_array($versao, $todas, true))
        return [400, mcp_erro($id, -32022, 'Unsupported protocol version', ['supported' => $todas, 'requested' => $versao])];

    $atual = $metodo !== 'initialize' && ($versao === MCP_ATUAL || $metodo === 'server/discover');
    if ($atual) {
        $nome = $metodo === 'tools/call' ? ($params['name'] ?? null) : null;
        if ($versaoMeta === null || !is_array($meta[MCP_META . 'clientCapabilities'] ?? null))
            return [400, mcp_erro($id, -32602, 'Missing required _meta fields: ' . MCP_META . 'protocolVersion and ' . MCP_META . 'clientCapabilities')];
        if ($cab['versao'] !== $versaoMeta || $cab['metodo'] !== $metodo || ($nome !== null && $cab['nome'] !== $nome))
            return [400, mcp_erro($id, -32020, 'Header mismatch: MCP-Protocol-Version, Mcp-Method and Mcp-Name must match the body')];
    }

    $cache = $atual ? ['ttlMs' => 3600000, 'cacheScope' => 'public'] : [];
    switch ($metodo) {
        case 'initialize':
            $pedida = $params['protocolVersion'] ?? '';
            $r = ['protocolVersion' => in_array($pedida, MCP_ANTERIORES, true) ? $pedida : MCP_ANTERIORES[0],
                  'capabilities' => ['tools' => (object) []], 'serverInfo' => MCP_SERVIDOR, 'instructions' => MCP_INSTRUCOES];
            break;
        case 'server/discover':
            $r = ['supportedVersions' => $todas, 'capabilities' => ['tools' => (object) []], 'instructions' => MCP_INSTRUCOES] + $cache;
            break;
        case 'ping':
            if ($atual) return [404, mcp_erro($id, -32601, 'Method not found')];
            $r = [];
            break;
        case 'tools/list':
            $r = ['tools' => mcp_ferramentas()] + $cache;
            break;
        case 'tools/call':
            $args = $params['arguments'] ?? [];
            if (!is_string($params['name'] ?? null) || !is_array($args)) return [$atual ? 400 : 200, mcp_erro($id, -32602, 'Invalid tool call')];
            $r = mcp_chamar($params['name'], $args);
            if ($r === null) return [$atual ? 400 : 200, mcp_erro($id, -32602, 'Unknown tool: ' . $params['name'])];
            break;
        default:
            return [$atual ? 404 : 200, mcp_erro($id, -32601, 'Method not found')];
    }
    if ($atual) $r = ['resultType' => 'complete'] + $r + ['_meta' => [MCP_META . 'serverInfo' => MCP_SERVIDOR]];
    return [200, ['jsonrpc' => '2.0', 'id' => $id, 'result' => (object) $r]];
}

/* ---------------------------------------------------------------- ferramentas */
function mcp_ferramentas(): array {
    $lista = json_decode(file_get_contents(__DIR__ . '/ferramentas.json'))->ferramentas;   // objetos, para {} continuar {}
    foreach ($lista as $f) $f->annotations = ['readOnlyHint' => true, 'destructiveHint' => false, 'idempotentHint' => true, 'openWorldHint' => false];
    return $lista;
}

function mcp_chamar(string $nome, array $args): ?array {
    $def = null;
    foreach (json_decode(file_get_contents(__DIR__ . '/ferramentas.json'), true)['ferramentas'] as $f) if ($f['name'] === $nome) $def = $f;
    if (!$def) return null;
    $falha = mcp_conferir($args, $def['inputSchema']);
    if ($falha !== null) return ['content' => [['type' => 'text', 'text' => $falha]], 'isError' => true];
    $r = match ($nome) {
        'search_building_sales' => fer_vendas($args['street'], isset($args['number']) ? (int) $args['number'] : null),
        'get_neighborhood_prices' => fer_bairros($args['neighborhood'] ?? null),
        'get_market_rates' => fer_taxas(),
        'list_homes_for_sale' => fer_imoveis($args),
        'get_broker_contact' => fer_contato(),
    };
    return ['content' => [['type' => 'text', 'text' => json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]], 'structuredContent' => $r, 'isError' => false];
}

/** Confere os argumentos com o inputSchema (só o que ferramentas.json usa). Devolve o erro, ou null. */
function mcp_conferir(array $args, array $esquema): ?string {
    foreach ($esquema['required'] ?? [] as $k) if (!isset($args[$k])) return "Missing argument: $k";
    foreach ($args as $k => $v) {
        $p = $esquema['properties'][$k] ?? null;
        if (!$p) return "Unknown argument: $k";
        $ok = match ($p['type']) {
            'string' => is_string($v),
            'integer' => is_int($v) || (is_float($v) && floor($v) === $v),
            'number' => is_int($v) || is_float($v),
        };
        if (!$ok) return "$k must be of type {$p['type']}";
        if (isset($p['enum']) && !in_array($v, $p['enum'], true)) return "$k must be one of: " . implode(', ', $p['enum']);
        if (isset($p['minimum']) && $v < $p['minimum']) return "$k must be at least {$p['minimum']}";
        if (isset($p['maximum']) && $v > $p['maximum']) return "$k must be at most {$p['maximum']}";
        if (is_string($v)) {
            $n = preg_match_all('/./us', $v);
            if ($n === false) return "$k must be valid UTF-8";
            if ($n > ($p['maxLength'] ?? 500)) return "$k is too long";
            if ($n < ($p['minLength'] ?? 0)) return "$k is too short";
        }
    }
    return null;
}

function mcp_dados(string $arq): array {
    $d = json_decode((string) file_get_contents(dirname(__DIR__) . '/' . $arq), true);
    if (!is_array($d)) throw new RuntimeException("$arq ilegível");
    return $d;
}

/* ---- endereços: a mesma regra de assets/js/predio.js (palavras, nota, ruaBonita); mudou lá, mude aqui ---- */
const TIPOS_RUA = ['R' => 'Rua', 'AV' => 'Av.', 'AL' => 'Alameda', 'PC' => 'Praça', 'PCA' => 'Praça', 'TV' => 'Travessa', 'LG' => 'Largo', 'VL' => 'Vila', 'EST' => 'Estrada', 'VD' => 'Viaduto', 'PQ' => 'Parque', 'PSG' => 'Passagem', 'PTE' => 'Ponte', 'AC' => 'Acesso', 'PSP' => 'Passagem'];
const ABREV = [
    'DR' => 'DOUTOR', 'DRA' => 'DOUTORA', 'PROF' => 'PROFESSOR', 'PROFA' => 'PROFESSORA', 'CEL' => 'CORONEL', 'BR' => 'BARAO', 'STO' => 'SANTO', 'STA' => 'SANTA', 'S' => 'SAO',
    'GAL' => 'GENERAL', 'GEN' => 'GENERAL', 'COM' => 'COMENDADOR', 'COMEN' => 'COMENDADOR', 'ENG' => 'ENGENHEIRO', 'PRES' => 'PRESIDENTE', 'PRSA' => 'PRINCESA', 'MIN' => 'MINISTRO',
    'CAP' => 'CAPITAO', 'PDE' => 'PADRE', 'PE' => 'PADRE', 'DES' => 'DESEMBARGADOR', 'DESEM' => 'DESEMBARGADOR', 'BRIG' => 'BRIGADEIRO', 'MAL' => 'MARECHAL', 'ALM' => 'ALMIRANTE',
    'SEN' => 'SENADOR', 'DEP' => 'DEPUTADO', 'VER' => 'VEREADOR', 'MAJ' => 'MAJOR', 'TEN' => 'TENENTE', 'SGT' => 'SARGENTO', 'SARG' => 'SARGENTO', 'CONS' => 'CONSELHEIRO',
    'CON' => 'CONSELHEIRO', 'JORN' => 'JORNALISTA', 'MAEST' => 'MAESTRO', 'VISC' => 'VISCONDE', 'CDE' => 'CONDE', 'MQS' => 'MARQUES', 'MARQ' => 'MARQUES', 'GOV' => 'GOVERNADOR',
    'COMTE' => 'COMANDANTE', 'CMTE' => 'COMANDANTE', 'JR' => 'JUNIOR', 'FCO' => 'FRANCISCO', 'BAND' => 'BANDEIRANTE', 'ARQ' => 'ARQUITETO', 'IRM' => 'IRMAO', 'FR' => 'FREI',
    'DQ' => 'DUQUE', 'N' => 'NOSSA', 'SRA' => 'SENHORA', 'VIG' => 'VIGARIO', 'MONS' => 'MONSENHOR', 'EMB' => 'EMBAIXADOR', 'ARCEB' => 'ARCEBISPO', 'CARD' => 'CARDEAL'];
const PONTO = ['DR', 'DRA', 'PROF', 'PROFA', 'CEL', 'BR', 'STO', 'STA', 'S', 'GAL', 'GEN', 'COM', 'COMEN', 'ENG', 'PRES', 'PRSA', 'MIN', 'CAP', 'PDE', 'PE', 'DES', 'DESEM', 'BRIG', 'MAL', 'ALM', 'SEN', 'DEP', 'VER', 'MAJ', 'TEN', 'SGT', 'SARG', 'CONS', 'CON', 'JORN', 'MAEST', 'VISC', 'CDE', 'MQS', 'MARQ', 'GOV', 'COMTE', 'CMTE', 'JR', 'FCO', 'BAND', 'ARQ', 'IRM', 'FR', 'DQ', 'D', 'SRA', 'VIG', 'MONS', 'EMB'];
const PALAVRAS_TIPO = ['RUA', 'R', 'AVENIDA', 'AV', 'AVN', 'ALAMEDA', 'AL', 'PRACA', 'PC', 'PCA', 'TRAVESSA', 'TV', 'LARGO', 'LG', 'VILA', 'ESTRADA', 'EST', 'VIADUTO', 'VD', 'PARQUE', 'PQ', 'PASSAGEM', 'PSG', 'PSP', 'ACESSO', 'AC'];
const EXTENSO = ['S' => 'São', 'STO' => 'Santo', 'STA' => 'Santa', 'SRA' => 'Senhora', 'N' => 'Nossa'];
const MIUDAS = ['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'D', 'DI', 'DEL', 'DU', 'LA', 'LE'];

function limpar(string $s): string {
    $s = strtr($s, ['á' => 'a', 'à' => 'a', 'â' => 'a', 'ã' => 'a', 'ä' => 'a', 'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'í' => 'i', 'ì' => 'i', 'î' => 'i', 'ï' => 'i',
        'ó' => 'o', 'ò' => 'o', 'ô' => 'o', 'õ' => 'o', 'ö' => 'o', 'ú' => 'u', 'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'ç' => 'c', 'ñ' => 'n',
        'Á' => 'A', 'À' => 'A', 'Â' => 'A', 'Ã' => 'A', 'Ä' => 'A', 'É' => 'E', 'È' => 'E', 'Ê' => 'E', 'Ë' => 'E', 'Í' => 'I', 'Ì' => 'I', 'Î' => 'I', 'Ï' => 'I',
        'Ó' => 'O', 'Ò' => 'O', 'Ô' => 'O', 'Õ' => 'O', 'Ö' => 'O', 'Ú' => 'U', 'Ù' => 'U', 'Û' => 'U', 'Ü' => 'U', 'Ç' => 'C', 'Ñ' => 'N']);
    $s = preg_replace('/\p{Mn}+/u', '', $s) ?? $s;   // acento em caractere separado
    return trim(preg_replace('/\s+/', ' ', preg_replace('/[^A-Z0-9 ]+/', ' ', strtoupper($s))));
}

function palavras(string $rua, bool $ehGuia): array {
    $out = [];
    foreach (array_values(array_filter(explode(' ', limpar($rua)), 'strlen')) as $i => $w) {
        if ($i === 0 && in_array($w, PALAVRAS_TIPO, true)) continue;
        if (in_array($w, MIUDAS, true) || (!$ehGuia && ctype_digit($w))) continue;
        $out[] = isset(ABREV[$w]) && strlen($w) < strlen(ABREV[$w]) ? ABREV[$w] : $w;
    }
    return $out;
}

function rua_bonita(string $rua): string {
    $out = [];
    foreach (explode(' ', $rua) as $i => $w) {
        $cap = ucfirst(strtolower($w));
        if ($i === 0 && isset(TIPOS_RUA[$w])) $out[] = TIPOS_RUA[$w];
        elseif ($i > 0 && in_array($w, MIUDAS, true)) $out[] = strtolower($w);
        elseif (isset(EXTENSO[$w])) $out[] = EXTENSO[$w];
        elseif (in_array($w, PONTO, true)) $out[] = "$cap.";
        elseif (preg_match('/^[IVX]{1,4}$/', $w)) $out[] = $w;
        else $out[] = $cap;
    }
    return implode(' ', $out);
}

function nota(array $digitadas, array $daRua): float {
    if (!$digitadas || !$daRua) return 0;
    $acertos = 0;
    foreach ($digitadas as $w)
        foreach ($daRua as $r)
            if ($r === $w || (strlen($w) >= 3 && str_starts_with($r, $w)) || (strlen($r) >= 3 && str_starts_with($w, $r))) { $acertos++; break; }
    if ($acertos < count($digitadas)) return $acertos / count($digitadas) * 0.5;
    return 0.5 + 0.5 * min(1, count($digitadas) / count($daRua));
}

function mediana(array $v): float { sort($v); $n = count($v); $m = intdiv($n, 2); return $n % 2 ? $v[$m] : ($v[$m - 1] + $v[$m]) / 2; }
function privativa(float $a): int { $v = $a / ($a <= 45 ? 1.35 : ($a <= 90 ? 1.6 : ($a <= 180 ? 1.8 : 1.95))); $p = $v < 50 ? 1 : 5; return (int) (round($v / $p) * $p); }

/* ---- as cinco ferramentas ---- */
function fer_vendas(string $rua, ?int $numero): array {
    $D = mcp_dados('dados/predios.json');
    $R = mcp_dados('dados/regioes.json')['boletins'];
    /* "Rua Tal, 1.200" no campo da rua: como lerBusca() em predio.js, com o número do fim na frente ("Av. 9 de Julho, 5000") */
    $s = preg_replace('/\b(N|NO|NUM|NUMERO)\b\s*(?=\d)/', ' ', limpar(preg_replace('/(\d)\.(\d{3})(?!\d)/', '$1$2', $rua)));
    if (preg_match('/^(.*[A-Z].*?)\s+(\d{1,5})$/', $s, $m) || ($numero === null && preg_match('/^(.*?[A-Z].*?)\s+(\d{1,5})\b/', $s, $m))) {
        $rua = $m[1];
        $numero ??= (int) $m[2];
    }
    $base = ['source' => 'City of São Paulo, ITBI property-transfer records', 'source_page' => MCP_BASE . '/en/predio/', 'updated' => $D['atualizado'],
             'period' => ['from' => $D['periodo'][0], 'to' => $D['periodo'][1]]];
    $dig = palavras($rua, false);
    $notas = [];
    foreach ($D['ruas'] as $i => $r) { $n = nota($dig, palavras($r, true)); if ($n >= 0.5 + 1e-9) $notas[$i] = $n; }
    if (!$notas) return ['status' => 'not_covered', 'message' => 'No recorded sale found on this street in the covered neighborhoods. Check the spelling, or ask the broker.', 'buildings' => []] + $base;
    $melhor = max($notas);
    $naRua = array_values(array_filter($D['predios'], fn($p) => ($notas[$p[0]] ?? 0) === $melhor));
    $curto = fn($p) => ['address' => rua_bonita($D['ruas'][$p[0]]) . ', ' . $p[1], 'street' => rua_bonita($D['ruas'][$p[0]]), 'number' => $p[1], 'area' => $R[$p[2]]['nome'] ?? $p[2],
                        'recorded_sales' => array_sum(array_map(fn($pl) => count($pl[1]), $p[6]))];
    $achados = $numero === null ? $naRua : array_values(array_filter($naRua, fn($p) => $p[1] === $numero));
    if (count($achados) === 1) return ['status' => 'found', 'buildings' => [fer_predio($achados[0], $D, $R)], 'note' => 'The ITBI record uses the built area on the property tax roll; private area is an estimate. Bulk sales are left out of the price range. Past sales do not value a specific unit.'] + $base;
    $total = count($achados);
    if ($achados) {
        usort($achados, fn($a, $b) => [$a[0], $a[1]] <=> [$b[0], $b[1]]);
        return ['status' => 'choose_building', 'message' => 'More than one building matches. Call again with the exact street and number.', 'total' => $total, 'buildings' => array_map($curto, array_slice($achados, 0, 40))] + $base;
    }
    usort($naRua, fn($a, $b) => abs($a[1] - $numero) <=> abs($b[1] - $numero));
    return ['status' => 'no_sales_at_number', 'message' => "No sale recorded at number $numero in the period. These are the closest buildings with sales.", 'buildings' => array_map($curto, array_slice($naRua, 0, 8))] + $base;
}

function fer_predio(array $p, array $D, array $R): array {
    [$iRua, $numero, $bol, , , $ano, $plantas] = $p;
    $tipos = ['a' => 'apartment', 'f' => 'serviced flat', 'c' => 'office unit'];
    $out = [];
    foreach ($plantas as [$area, $vs]) {
        $vals = array_map(fn($v) => $v[1] * 1000, array_values(array_filter($vs, fn($v) => !$v[3])));
        usort($vs, fn($a, $b) => strcmp($b[0], $a[0]));
        $pl = ['type' => $tipos[$vs[0][2]] ?? $vs[0][2], 'itbi_area_m2' => $area];
        if ($vs[0][2] !== 'c') $pl['estimated_private_area_m2'] = privativa($area);
        $pl['price_range_brl'] = $vals ? ['sales' => count($vals), 'lowest' => min($vals), 'median' => mediana($vals), 'highest' => max($vals)] : null;
        $pl['latest_sales'] = array_map(fn($v) => ['month' => substr($v[0], 0, 4) . '-' . substr($v[0], 4), 'price_brl' => $v[1] * 1000] + ($v[3] ? ['bulk_sale' => true] : []), array_slice($vs, 0, 20));
        $out[] = $pl;
    }
    return ['address' => rua_bonita($D['ruas'][$iRua]) . ", $numero", 'area' => $R[$bol]['nome'] ?? $bol, 'year_built' => $ano ?: null,
            'area_page' => MCP_BASE . "/en/$bol/", 'floor_plans' => $out];
}

/** Bairros que têm página com outro nome (Moema está no boletim da Vila Nova Conceição): lista de "predio" em scripts/seo-boletins.json. */
const BAIRRO_BOLETIM = ['VILA OLIMPIA' => 'itaimbibi', 'ITAIM' => 'itaimbibi', 'MOEMA' => 'vilanovaconceicao', 'INDIANOPOLIS' => 'vilanovaconceicao', 'VILA MADALENA' => 'pinheiros', 'ALTO DA LAPA' => 'vilaleopoldina',
    'CHACARA SANTO ANTONIO' => 'brooklin', 'PANAMBY' => 'vilaandrade', 'CHACARA FLORA' => 'altodaboavista', 'JARDIM PAULISTA' => 'jardins', 'CERQUEIRA CESAR' => 'jardins', 'JARDIM EUROPA' => 'jardins', 'JARDIM AMERICA' => 'jardins'];

function fer_bairros(?string $bairro): array {
    $d = mcp_dados('dados/regioes.json');
    $base = ['source' => 'City of São Paulo, ITBI property-transfer records', 'updated' => $d['atualizado'], 'unit' => 'BRL per m² of estimated private area, median'];
    $aaaamm = fn($n) => intdiv($n, 100) . '-' . str_pad((string) ($n % 100), 2, '0', STR_PAD_LEFT);
    $linha = fn($slug, $b) => ['area' => $b['nome'], 'price_per_m2_brl' => $b['todos']['kpi']['m2'], 'change_12m_percent' => $b['todos']['kpi']['m2_var'],
        'sales_12m' => $b['todos']['kpi']['n'], 'sales_change_12m_percent' => $b['todos']['kpi']['n_var'], 'last_month' => $aaaamm($b['periodo'][1]), 'source_page' => MCP_BASE . "/en/$slug/"];
    $q = $bairro === null ? '' : limpar($bairro);
    if ($q === '') {
        $l = [];
        foreach ($d['boletins'] as $slug => $b) $l[] = $linha($slug, $b);
        return ['status' => 'found', 'areas' => $l] + $base;
    }
    $slug = BAIRRO_BOLETIM[$q] ?? null;
    /* nome exato antes de nome parcial: "Cidade Jardim" também é um trecho dentro do boletim do Morumbi */
    foreach ([fn($n) => $n === $q, fn($n) => strlen($q) >= 4 && str_contains($n, $q)] as $bate)
        foreach ($d['boletins'] as $s => $b) $slug ??= $bate(limpar($b['nome'])) ? $s : null;
    if ($slug === null) return ['status' => 'not_covered', 'message' => 'No bulletin covers this neighborhood.', 'available' => array_values(array_map(fn($b) => $b['nome'], $d['boletins'])), 'areas' => []] + $base;
    $b = $d['boletins'][$slug];
    $anos = fn($serie) => array_map(fn($s) => ['year' => $s[0], 'sales' => $s[1], 'price_per_m2_brl' => $s[2]], $serie);
    $subs = [];
    foreach ($b['subs'] ?? [] as $s) $subs[] = ['area' => $s['nome']['en'] ?? $s['nome'], 'price_per_m2_brl' => $s['kpi']['m2'] ?? null, 'change_12m_percent' => $s['kpi']['m2_var'] ?? null, 'sales_12m' => $s['kpi']['n'] ?? null];
    return ['status' => 'found', 'areas' => [$linha($slug, $b) + ['history' => $anos($b['todos']['serie']), 'months_in_last_year' => $b['meses_ultimo_ano'], 'parts' => $subs]]] + $base;
}

function fer_taxas(): array {
    $bc = mcp_dados('dados/dados-sgs.json');
    $al = mcp_dados('dados/dados-alugueis.json');
    $nomes = [
        'selic' => 'Selic target rate', 'jurosImob' => 'Average mortgage rate, individuals', 'tr' => 'TR reference rate', 'ptax' => 'US dollar, PTAX selling rate', 'ipca12m' => 'IPCA inflation, 12 months',
        'ipca' => 'IPCA inflation, month', 'igpm' => 'IGP-M, month', 'incc' => 'INCC construction cost index, month',
        'ivar' => 'IVAR residential rent index, month', 'ivar12m' => 'IVAR residential rent index, 12 months', 'aluguelSp' => 'FipeZap average residential rent, São Paulo',
        'aluguelSp12m' => 'FipeZap residential rent, São Paulo, 12-month change', 'rentabilidadeSp' => 'FipeZap gross rental yield, São Paulo (monthly rate × 12)'];
    $un = ['% a.a.' => '% per year', '% a.m.' => '% per month', '% 12m' => '% in 12 months', 'BRL por USD' => 'BRL per USD', 'R$/m² por mês' => 'BRL per m² per month'];
    $l = [];
    foreach ([[$bc, 'Central Bank of Brazil (SGS)'], [$al, null]] as [$d, $fonte])
        foreach ($nomes as $k => $nome) {
            $s = $d['series'][$k] ?? null;
            if (!isset($s['ultimo']['valor'])) continue;
            $mensal = ($s['periodicidade'] ?? '') === 'mensal';
            $l[] = ['id' => $k, 'name' => $nome, 'value' => $s['ultimo']['valor'], 'unit' => $un[$s['unidade']] ?? $s['unidade'],
                    'reference' => $mensal ? substr($s['ultimo']['data'], 0, 7) : $s['ultimo']['data'], 'source' => $fonte ?? (str_starts_with($k, 'ivar') ? 'FGV IBRE' : 'Fipe, FipeZAP')];
        }
    return ['rates' => $l, 'updated' => substr($bc['atualizadoEm'], 0, 10), 'source_page' => MCP_BASE . '/en/'];
}

function fer_imoveis(array $a): array {
    $d = mcp_dados('oportunidades/dados/oportunidades.json');
    $bairros = ['brooklin' => 'Brooklin', 'itaim-bibi' => 'Itaim Bibi', 'vila-olimpia' => 'Vila Olímpia'];
    $tipos = ['apartamento' => 'apartment', 'cobertura' => 'penthouse', 'casa' => 'house'];
    $l = array_values(array_filter($d['imoveis'], fn($i) =>
        (!isset($a['neighborhood']) || $i['bairro'] === $a['neighborhood']) && (!isset($a['max_price_brl']) || $i['preco'] <= $a['max_price_brl'])
        && (!isset($a['min_bedrooms']) || ($i['dorm'] ?? 0) >= $a['min_bedrooms']) && (!isset($a['min_area_m2']) || ($i['area'] ?? 0) >= $a['min_area_m2'])));
    usort($l, fn($x, $y) => ($x['ordem'] ?? 999) <=> ($y['ordem'] ?? 999));
    $homes = array_map(fn($i) => ['reference' => $i['ref'], 'neighborhood' => $bairros[$i['bairro']] ?? $i['bairro'], 'type' => $tipos[$i['tipo']] ?? $i['tipo'], 'usable_area_m2' => $i['area'],
        'bedrooms' => $i['dorm'], 'suites' => $i['suites'], 'parking_spaces' => $i['vagas'], 'asking_price_brl' => $i['preco'], 'monthly_condo_fee_brl' => $i['condominio'], 'summary' => $i['chamada']['en'] ?? null], array_slice($l, 0, (int) ($a['limit'] ?? 20)));
    return ['total' => count($l), 'homes' => $homes, 'updated' => $d['atualizado'], 'source_page' => MCP_BASE . '/en/oportunidades/',
            'note' => 'Asking prices and availability change. Quote the reference when contacting the broker.'];
}

function fer_contato(): array {
    return ['name' => 'Andrea Longobardi', 'role' => 'Licensed real estate broker, São Paulo, Brazil', 'license' => 'CRECI-SP 338018-F', 'whatsapp' => '+55 11 95439-5027', 'whatsapp_link' => 'https://wa.me/5511954395027',
            'email' => 'reception@liveandlearnbrazil.com', 'languages' => ['Portuguese', 'English', 'Chinese', 'Italian'],
            'pages' => ['about' => MCP_BASE . '/en/about/', 'contact' => MCP_BASE . '/en/contact/', 'terms' => MCP_BASE . '/en/terms/', 'privacy' => MCP_BASE . '/en/privacidade/'], 'source_page' => MCP_BASE . '/en/contact/'];
}

/* no fim: as constantes de cima precisam existir antes de atender */
if (!defined('MCP_SEM_HTTP')) mcp_atender();
