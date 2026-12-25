# Seu condomínio · busca das vendas por condomínio (20/12/2026; região do condomínio desde 21/12/2026)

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

## Região do condomínio (21/12/2026)

Ao lado das vendas, a página mostra a microrregião do boletim em que o condomínio fica (Brooklin
Paulista e Novo, Lado Berrini, Chácara Santo Antônio, Panorama e Real Parque etc.) com:

- liquidez: vendas de apartamentos por ano, de 2021 até o último mês da base, e as dos últimos 12 meses;
- valorização: mediana do m² pela área privativa estimada, ano a ano (com menos de 40 vendas em algum
  ano, a página mostra a da região toda do boletim e avisa);
- aluguel: FipeZap da cidade de São Paulo nos últimos 5 anos (`aluguelSp5a` e `rentabilidadeSp5a` em
  `dados/dados-alugueis.json`, gravados por `scripts/buscar-alugueis.js`) e, quando a Fipe publica o
  bairro no informe do mês (Pinheiros, Itaim Bibi, Moema), o valor dele.

A subárea de cada condomínio vai no índice (`predios.json`, 8º campo), calculada por `gerar-indice.py`
a partir do mapa de cada boletim. Os números de liquidez e valorização vêm dos próprios boletins:

    python3 scripts/predios/gerar-regioes.py

Rode os dois scripts sempre que os boletins forem atualizados.

## Primeira tela e medição (24/12/2026)

O box da abertura (`#exemplo`) lista o que a leitura gratuita traz, escrito no HTML das duas páginas. Ao mudar a
página enviada, confira se a lista continua verdadeira. "Ver um condomínio de exemplo" abre a Rua São Paulo Antigo, 500.

Abaixo do box, `#exemplo-leitura` mostra uma leitura inteira com a aparência do PDF. O trecho entre `exemplo:inicio` e
`exemplo:fim` é gerado fora deste repositório (`leitura-gratuita/fonte/exemplo-site.mjs`): não editar à mão.

A área privativa de cada planta é estimada pelo fator dos boletins (1,35 a 1,95, conforme o tamanho).

No Matomo, Eventos: "Busca" (Achou, com o bairro; Pediu escolha; Não achou; Abriu o exemplo) e "Estudo" (Abriu o
formulário, Leitura gratuita enviada, Aviso de venda nova, Compra e venda). O endereço não é enviado.
