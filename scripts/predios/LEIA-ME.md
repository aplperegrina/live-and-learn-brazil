# Seu prédio · busca das vendas por prédio (20/12/2026)

Página: `realestate/predio/` (português) e `realestate/en/predio/` (inglês). As duas usam
`assets/js/predio.js` e `assets/css/predio.css`, com os textos nas duas línguas dentro do JS.

## Dados

`realestate/dados/predios.json` é gerado a partir das guias de ITBI já recortadas pelos perímetros
dos boletins (`vendas_perimetros.csv`, no computador da Andrea, em
`C:\Users\aplpe\matchmaking\motor_sites_imobiliarios\dados_itbi`):

    python3 scripts/predios/gerar-indice.py "C:/Users/aplpe/matchmaking/motor_sites_imobiliarios/dados_itbi/vendas_perimetros.csv"

Recorte: apartamento, flat e sala comercial em condomínio; vendas desde jan/2024; valor a partir de
R$ 150 mil e não abaixo do valor venal de referência. Prédio = SQL do lote + rua + número. O bairro
de cada prédio sai do polígono do boletim (`realestate/radar/perimetros.json`). Vendas em lote
(3 ou mais no mesmo prédio no mesmo dia) ficam marcadas e não entram na faixa de preço.

Rode de novo quando a planilha de ITBI ganhar meses novos (a Prefeitura publica com atraso).

## Alerta do prédio

O formulário da página grava em `api/alerta.php`, que guarda cada pedido em
`_dados_boletins/alertas.csv` (fora da pasta pública, no servidor) e manda um e-mail para
reception@liveandlearnbrazil.com. Quem pede precisa marcar o consentimento.

Para avisar quem pediu, depois de gerar o índice novo:

    python3 scripts/predios/avisos.py alertas.csv predios-antes.json realestate/dados/predios.json avisos.csv

`avisos.csv` sai com o contato, o prédio, as vendas novas e a mensagem pronta (português ou inglês).
Os avisos são mandados pela Andrea; o script não envia nada.

## Lançamentos perto do prédio

A página lê `realestate/radar/empreendimentos.json` (gerado pelo radar, só no servidor, fora do git)
e lista os empreendimentos a até 1 km do prédio buscado, com a fase de cada um.
