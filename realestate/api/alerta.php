<?php
/* Aviso de venda nova no prédio (página predio/, 20/12/2026)

   POST JSON: {predio:"R VERBO DIVINO|1061", endereco:"Rua Verbo Divino, 1061", bairro:"brooklin",
               nome?, contato, papel?:"mora"|"aluga"|"carteira"|"vender"|"inquilino"|"comprar"|"corretor", proprietario?:bool, consentimento:true, idioma:"pt"|"en", site:""}

   Guarda a inscrição em <pasta privada>/alertas.csv (fora da pasta pública quando possível, como a
   enquete dos boletins) e avisa a Andrea por e-mail. Quem manda os avisos de venda nova é a Andrea,
   a cada atualização das guias de ITBI, com scripts/predios/avisos.py, que cruza este arquivo com o
   índice de prédios antigo e o novo.

   LGPD: só entra com o consentimento marcado; o contato serve só para os avisos daquele prédio; o
   endereço IP não é guardado (só um hash do dia, para limitar abusos). Para cancelar, a pessoa responde
   a qualquer aviso e a linha sai do arquivo. */
date_default_timezone_set('America/Sao_Paulo');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo '{"ok":false,"erro":"metodo"}'; exit; }

$DIR = getenv('MM_DADOS') ? dirname(getenv('MM_DADOS')) : dirname(__DIR__, 3) . '/_dados_boletins';
if (!is_dir($DIR) && !@mkdir($DIR, 0750, true)) { $DIR = __DIR__ . '/../_dados'; }
if (!is_dir($DIR)) { mkdir($DIR, 0750, true); }
if (!file_exists("$DIR/.htaccess")) { file_put_contents("$DIR/.htaccess", "Require all denied\n"); }

$in = json_decode(file_get_contents('php://input'), true);
if (!is_array($in)) { http_response_code(400); echo '{"ok":false,"erro":"json"}'; exit; }

/* robô: o campo escondido "site" vem preenchido */
if (!empty($in['site'])) { echo '{"ok":true}'; exit; }

$limpa = fn($s, $n) => trim(mb_substr(preg_replace('/[\r\n\t]+/', ' ', strip_tags((string)$s)), 0, $n));
$predio = $limpa($in['predio'] ?? '', 120);
$endereco = $limpa($in['endereco'] ?? '', 120);
$bairro = preg_replace('/[^a-z]/', '', strtolower((string)($in['bairro'] ?? '')));
$nome = $limpa($in['nome'] ?? '', 80);
$contato = $limpa($in['contato'] ?? '', 120);
/* "Neste prédio, eu sou" (20/12/2026). Vai na coluna "proprietario" do CSV, que já existia: "sim (mora)", "não (inquilino)". */
$PAPEIS = ['mora' => 'proprietário e mora', 'aluga' => 'proprietário e aluga', 'carteira' => 'tem este e outros imóveis', 'vender' => 'quer vender', 'inquilino' => 'inquilino', 'comprar' => 'pesquisa para comprar', 'corretor' => 'corretor de imóveis'];
$papel = (string)($in['papel'] ?? '');
if (!isset($PAPEIS[$papel])) $papel = '';
$dono = $papel !== '' ? (in_array($papel, ['mora', 'aluga', 'carteira', 'vender'], true) ? 'sim' : 'não') . " ($papel)" : (!empty($in['proprietario']) ? 'sim' : 'não');
$papelTexto = $papel !== '' ? $PAPEIS[$papel] : 'não informou';
$idioma = ($in['idioma'] ?? 'pt') === 'en' ? 'en' : 'pt';

$BAIRROS = ['brooklin', 'morumbi', 'cidadejardim', 'itaimbibi', 'vilanovaconceicao', 'pinheiros',
  'jardins', 'altodepinheiros', 'vilaleopoldina', 'campobelo', 'altodaboavista', 'vilaandrade'];
$emailOk = (bool)filter_var($contato, FILTER_VALIDATE_EMAIL);
$foneOk = strlen(preg_replace('/\D/', '', $contato)) >= 10;
if (!preg_match('/^[A-Z0-9 .\'-]+\|\d{1,5}$/u', $predio) || !in_array($bairro, $BAIRROS, true) || !($emailOk || $foneOk) || empty($in['consentimento'])) {
  http_response_code(400); echo '{"ok":false,"erro":"dados"}'; exit;
}

/* no máximo 8 inscrições por dia vindas do mesmo endereço IP */
$ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . date('Y-m-d') . '|alerta|lnl');
$arqCont = "$DIR/alertas-limite.json";
$fp = fopen($arqCont, 'c+'); flock($fp, LOCK_EX);
$lim = json_decode(stream_get_contents($fp) ?: '{}', true) ?: [];
if (($lim['dia'] ?? '') !== date('Y-m-d')) $lim = ['dia' => date('Y-m-d'), 'n' => []];
$lim['n'][$ip] = ($lim['n'][$ip] ?? 0) + 1;
ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($lim)); fflush($fp); flock($fp, LOCK_UN); fclose($fp);
if ($lim['n'][$ip] > 8) { http_response_code(429); echo '{"ok":false,"erro":"limite"}'; exit; }

/* a mesma pessoa no mesmo prédio não entra duas vezes */
$arq = "$DIR/alertas.csv";
$novo = !file_exists($arq);
/* no CSV, texto que começa com = + - @ viraria fórmula ao abrir na planilha; telefone com + fica como está.
   A comparação de repetidos ignora o apóstrofo que $celula põe na frente. */
$celula = fn($s) => preg_match('/^[=+\-@]/', $s) && !preg_match('/^\+[\d\s().-]+$/', $s) ? "'" . $s : $s;
$semEspaco = fn($s) => mb_strtolower(preg_replace('/\s+/', '', ltrim($s, "'")));
$chave = $semEspaco($contato) . '#' . $predio;
if (!$novo) {
  $h = fopen($arq, 'r');
  fgetcsv($h);
  while (($l = fgetcsv($h)) !== false) {
    if (count($l) >= 6 && $semEspaco($l[5]) . '#' . $l[1] === $chave) { fclose($h); echo '{"ok":true,"repetido":true}'; exit; }
  }
  fclose($h);
}
$f = fopen($arq, 'a'); flock($f, LOCK_EX);
if ($novo) fputcsv($f, ['data', 'predio', 'endereco', 'bairro', 'nome', 'contato', 'proprietario', 'idioma', 'consentimento']);
fputcsv($f, [date('Y-m-d H:i'), $predio, $celula($endereco), $bairro, $celula($nome), $celula($contato), $dono, $idioma, 'sim ' . date('Y-m-d H:i')]);
flock($f, LOCK_UN); fclose($f);

@mail('reception@liveandlearnbrazil.com', "Aviso de venda nova: $endereco",
  "Nova inscrição no aviso de venda nova (página Seu condomínio).\n\nCondomínio: $endereco ($bairro)\nNome: $nome\nContato: $contato\nNeste condomínio: $papelTexto\nIdioma: $idioma\n",
  "From: noreply@liveandlearnbrazil.com\r\nContent-Type: text/plain; charset=utf-8");

echo '{"ok":true}';
