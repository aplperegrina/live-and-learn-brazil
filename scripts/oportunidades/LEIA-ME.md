# Triagem de oportunidades (Coelho da Fonseca → motor de avaliação → página Oportunidades)

Processo usado em 27/11/2026 para Brooklin, Itaim Bibi e Cidade Jardim. Os scripts foram escritos para aquela rodada:
caminhos e nomes de arquivo estão no código e precisam ser ajustados a cada nova rodada (veja "Ao reaproveitar").

## Etapas

1. `1_ler_busca_coelho.py URL saida.tsv`: lê todas as páginas de uma busca do site da Coelho da Fonseca (`&page=N`) e,
   para cada anúncio, a página do imóvel: rua, número, CEP, terreno e os IDs das fotos (`static.coelhodafonseca.com.br/images/imoveis/original/<id>.jpg`).
   Roda direto do Python (requests), sem navegador.
2. `2_avaliar_no_motor.py anuncios.tsv resultado.csv`: passa cada anúncio pelo motor do app (repositório privado
   `aplperegrina/meuestrategistadevendas`, pasta `assistente-corretor/app`, classe `Servico`), do mesmo jeito que o app faz:
   localização pelo endereço (ou número vizinho da mesma rua, ou SQL do ITBI amplo), área do IPTU estimada a partir da
   área do anúncio (método A4: `estimar_area_regua`), cobertura com área do apartamento-tipo. Grava `razao` = preço pedido ÷
   valor na mediana dos comparáveis, `camada` e `confianca`.
3. Seleção: `0,70 <= razao <= 1,10` e `confianca` alta ou média (regra de 29/11/2026, explicada mais abaixo; até 28/11/2026 era `razao <= 1`).
4. `3_ficha_dos_selecionados.py`: dados objetivos de cada selecionado (área útil/construída, terreno, dormitórios, suítes,
   vagas, condomínio, características da frase padrão do anúncio).
5. `4_montar_json_e_fotos.py`: escolhe 5 fotos por imóvel (`fotos_vitrine.py`: evita planta, foto repetida e foto com a marca
   sobre parede branca), tira a marca d'água (`tirar_marca.py` + `marca_dagua_alpha.npz`), grava WebP 960 px em
   `realestate/oportunidades/fotos/<ref>/` e o `realestate/oportunidades/dados/oportunidades.json`.
   Também gera a planilha de referências (ref da vitrine ↔ código e link da Coelho), que fica só com a Andrea.
6. `planilha_triagem.py`: planilha da triagem completa (selecionados, todos avaliados, não avaliados).
7. **Versão em inglês (desde 19/12/2026).** Todo imóvel novo precisa da chamada nos dois idiomas (`"chamada": {"pt": ..., "en": ...}`;
   inglês natural, para estrangeiros que se mudam para São Paulo, sem número de endereço). Depois de gravar o JSON, rodar
   `cd scripts/idiomas && node gerar.mjs` (na primeira vez, `npm install`): ele regrava `realestate/en/oportunidades/` com os
   imóveis do JSON (texto e dados estruturados), o `sitemap.xml` e o `llms.txt`. Publicar `realestate/en/` no mesmo commit.

8. **Imóveis no texto da página (desde 29/12/2026).** `gravar-lista.mjs` grava no HTML das duas línguas os cartões de todos os
   imóveis, a contagem, os filtros e a lista nos dados estruturados, para buscadores e assistentes que não executam JavaScript.
   O `gerar.mjs` da etapa 7 já o chama no fim. Se só o JSON mudou de leve (retirar um imóvel, corrigir preço), basta
   `node scripts/oportunidades/gravar-lista.mjs`. Sem isso, a página mostra os dados novos e o texto fica com os antigos.

## Ao reaproveitar (nova rodada, outros bairros)

- **Não renumerar o que já existe.** `4_montar_json_e_fotos.py` foi escrito para montar o JSON do zero. Numa nova rodada,
  ler o `oportunidades.json` atual, manter os imóveis existentes e acrescentar os novos com a próxima referência do bairro.
  A correspondência ref ↔ código da Coelho está na planilha `referencias_oportunidades.xlsx` (computador da Andrea, pasta Downloads);
  ela não vai para o repositório, que é público. Usar essa planilha para não repetir imóvel já publicado.
- **Prefixos de referência por bairro**: BK Brooklin, IT Itaim Bibi, CJ Cidade Jardim; criar um prefixo de 2 letras para cada bairro novo
  e acrescentar o bairro em `BAIRROS` (e, se tiver preposição diferente de "no", em `NO`) no `realestate/oportunidades/index.html`.
- **Duplicatas**: mesmo endereço e mesma área = mesma unidade anunciada mais de uma vez; fica a de menor preço.
- **Marca d'água**: `marca_dagua_alpha.npz` é o padrão da marca da Coelho em fotos 3:2 (1600×1067); fotos de outra proporção
  usam o mesmo padrão pela largura, com a altura achada por correlação. Conferir as capas numa folha de miniaturas.
- **Boletim do bairro**: se o bairro tiver boletim, a fileira do boletim já lê o JSON (constante `OP_BAIRRO` no boletim).
- **Avaliação feita pela Andrea**: imóvel com `"avaliacao": "andrea"` ganha o selo "Avaliado pessoalmente por Andrea".

## Segunda rodada (27/11/2026: Morumbi, Moema, Jardim Guedala)

- `2_avaliar_no_motor.py` ganhou a tabela `ALIAS`: ruas cuja grafia no ITBI é diferente da do anúncio (ex.: "Hastinfilo", "Dumont Vilares",
  "Azevedo Mqs", "Desem", "Comte"). Acrescentar novas equivalências a cada rodada, olhando os "endereço não localizado".
- `5_novos.py`: acrescenta os novos selecionados ao JSON existente (tira os já publicados pela planilha de referências e as duplicatas,
  continua a numeração por prefixo e refaz só o campo `ordem`, global por preço ÷ mediana). Prefixos novos: MO Moema, MR Morumbi, JG Jardim Guedala.
- `6_refazer_fotos.py` + `fotos_vitrine2.py` + `residuo.py`: escolha de fotos que evita a marca sobre parede clara e lisa (onde sobra resíduo
  do contorno das letras) e deixa por último as fotos fora de 3:2. Capa só entre as fotos sem esse risco.
- Fotos fora de 3:2 (fotos de celular 4:3, 16:9 etc.) trazem outra versão da marca: "COELHO DA FONSECA" numa linha só,
  centralizada, com largura proporcional à da foto, branca a ~30%. `marca_linha.py` remove essa versão:
  `marca_linha_alpha.npz` acha a faixa e testa se a marca está na foto (perspectivas de lançamento costumam vir sem marca);
  `marca_linha_a2.npz` é a opacidade por pixel, estimada com 177 fotos alinhadas uma a uma (ECC). Cada foto também é alinhada
  ao molde antes da remoção, e as letras não podem ficar mais escuras que o fundo ao redor (fotos retocadas depois da marca).
  Imagens pequenas (~900 px) às vezes trazem a marca em outra escala e não são reconhecidas: conferir na folha de fotos.
- O boletim do Morumbi mostra também os imóveis do Jardim Guedala (perímetro do boletim).

## Regra de seleção desde 29/11/2026

A Andrea mudou a regra em 29/11/2026: "casas e aptos mais que 30% abaixo da mediana não entram; entram casas e aptos até 10% acima da mediana".

- **Entra**: `0,70 <= razao <= 1,10` e `confianca` alta ou média. Vale para casas e apartamentos.
- **Não entra**: `razao < 0,70` (mais de 30% abaixo da mediana) nem `razao > 1,10`.
- `3_ficha_dos_selecionados.py` e `planilha_triagem.py` já usam a faixa (`RAZAO_MIN`, `RAZAO_MAX`). Na planilha de triagem, o Grupo C marca os que ficam fora por estarem mais de 30% abaixo.
- As coberturas sem vendas comparáveis (`"avaliacao": "sem_comparaveis"`) não têm razão e não são afetadas pela regra.
- Quando entrar o primeiro imóvel acima da mediana, os textos da página que dizem "na mediana ou abaixo" mudam junto (capa e descrições da página nos metadados, em português e em inglês), com a redação aprovada por ela. O bloco "Como é feita a seleção de oportunidades" (antes "Como escolho os imóveis") foi reescrito por ela em 30/11/2026 e não cita mais a mediana.
- A regra vale das próximas triagens em diante (decisão dela em 29/11/2026: "só nas próximas"). Os imóveis já publicados pela regra antiga ficam na página, inclusive os 21 que estavam com `razao < 0,70` naquela data; só saem se ela pedir. Os anúncios da faixa 1,00 a 1,10 das rodadas de 27 e 28/11/2026 não foram incluídos: passam pela regra nova quando o bairro tiver busca nova.

## Retirar um imóvel da página

Em 29/11/2026 a Andrea mandou tirar onze imóveis depois de ver os cartões na página: JG-02, JG-06, JG-07, MR-02, MR-03, MR-06, MR-12, MR-13, MR-26, VN-05 e VN-15. Em cada retirada:

- Tirar a ficha de `dados/oportunidades.json`, apagar a pasta `fotos/<ref>/` e rodar `node scripts/oportunidades/gravar-lista.mjs`. Os outros imóveis não mudam: referência e `ordem` ficam como estão (a página só usa `ordem` para ordenar; buraco na sequência não atrapalha). Atualizar `atualizado`.
- Na planilha de referências a linha **fica**, com a coluna `Situação` preenchida (data e motivo). É ela que impede o imóvel de voltar numa rodada seguinte: o `5_novos.py` tira dos novos todo código que está na planilha. Imóvel retirado por ela só volta se ela pedir.
- Referência retirada não é reaproveitada: a numeração continua pelo maior número do prefixo, contando também a planilha (o `5_novos.py` já faz isso).
- A fileira de oportunidades dos boletins lê o mesmo JSON e muda sozinha. Conferir a página (`?bairro=`, `?ref=` de um imóvel que ficou) e o boletim do bairro.
- A publicação pelo Git da hospedagem copia os arquivos por cima e não apaga do servidor o que saiu do repositório: as fotos do imóvel retirado continuam respondendo pelo endereço direto até serem apagadas pelo painel da hospedagem.

## Retomada em 07/12/2026: faixa de −20% a +15% da mediana

A página voltou ao ar só com apartamentos da avaliação primária de 04/12/2026 (270 imóveis lidos das telas do sistema da Coelho):
preço pedido entre 20% abaixo e 15% acima da mediana do próprio prédio (4 ou mais vendas no período da base) ou, sem isso,
da mediana das vendas de área e época parecidas a até 300 m. São 70 imóveis (Brooklin, Itaim Bibi e Vila Olímpia, prefixo novo VO).
As referências continuam a numeração antiga (BK a partir de 24, IT a partir de 62) para não repetir códigos já usados em anúncios.

- Cada anúncio é aberto pelo código: `https://www.coelhodafonseca.com.br/cf<código>` redireciona para a página do imóvel.
- Três fotos por imóvel, de três cômodos (sala, varanda ou cozinha, suíte), escolhidas olhando as fotos do anúncio; o campo
  `description` de cada imagem no JSON da página diz o cômodo e `category` 1 é a unidade (2 é o condomínio).
- Marca d'água: as fotos atuais (3240×2160) trazem a marca em linha única também em 3:2. `marca_linha_2026_12.py` usa o molde
  `molde_2026_12b.npz`, reestimado com 781 fotos (`estimar_molde_marca.py`), confere a posição e ajusta a opacidade foto a foto.
  Fotos fora de 3:2 em que esse molde não encaixa caem no `marca_linha.py`. Fotos pequenas (menos de ~900 px) não ficam limpas.
- `8_tratar_fotos_escolhidas.py`: tira a marca e trata luz, contraste e cor por código. `9_montar_json_faixa_mediana.py`: monta o JSON,
  copia as fotos e gera a planilha de referências. Cada imóvel tem o campo `chamada` (pt/en), mostrado no cartão.
- Os caminhos dentro desses scripts são os da sessão em que rodaram; ajustar antes de reaproveitar.
