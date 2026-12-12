# ADR 0008: Áreas desenhadas e quantitativo de tela

Status: aceito. Fase 5 do [PROMPT-APP](../PROMPT-APP.md); usa a malha do
[ADR 0006](0006-superficie-de-controle-mapa-e-quantitativos.md) e as zonas do
[ADR 0007](0007-projeto-em-dxf-e-proposta-de-arames.md).

## Decisão

### Áreas

- Novo no modelo da fachada: `areas`, polígonos com `tipo` (`corte`, `cheia` ou `tela`), `origem`
  (`manual` ou `automatica`), nome e `travado` (padrão vazio: arquivos antigos continuam válidos).
  Mesmos limites de forma dos vãos (dentro da fachada, com área, até 200 vértices).
- **Áreas automáticas** vêm da classificação do ADR 0006 (corte → `corte`, camada única → `cheia`,
  camadas com tela → `tela`): células vizinhas da mesma classe viram retângulos (corrida por linha,
  fundidos na vertical). São uma **simplificação**: ficam as 2.000 maiores regiões e a tela avisa
  quando houve corte. "Fora do admissível" não vira área. O usuário pode **aceitar** uma região
  (vira área editável) ou desenhar à mão.
- **Desenho manual:** criar (clique para cada vértice), mover vértices (arrastar ou digitar x e y em
  metros), remover vértice, apagar e **travar** (travada não se move nem se apaga sem destravar).
  Tudo é conferido pelo esquema do modelo antes de gravar.

### Quantitativo de tela

- Área líquida de tela = **união** de três fontes, contada célula a célula na malha (sem dupla
  contagem): (1) classe "camadas com tela" da classificação; (2) zonas de tela de projeto (DXF) e
  as faixas do perfil, quando houver; (3) áreas desenhadas do tipo `tela`. Vãos nunca entram.
  Cada fonte mostra só o que ela acrescenta às anteriores, e a soma é a área líquida.
- **Transpasse:** o parâmetro do perfil `tela.afastamentoEntreTelasMm` segue com rótulo neutro (§12
  item 2 do PROMPT-APP). Enquanto o dono não decidir, o app o lê como **transpasse entre faixas**
  do rolo: área com transpasse = líquida × L / (L − t), L = largura do rolo, t = transpasse.
  **Perda:** × (1 + perda%). Sem largura do rolo, transpasse ou perda, o fator não se aplica e a
  tela diz o que falta.
- **Rolos:** novo parâmetro `tela.comprimentoRoloMm` (a definir, `null`). Metros lineares = área
  bruta ÷ largura do rolo; rolos = teto(metros lineares ÷ comprimento). Painéis seguem a mesma conta
  com as dimensões do painel (largura e comprimento).
- **Faixas de projeto** (fundo de viga, topo de viga, eixo de laje, pilar): as larguras são do
  perfil e ficam "a definir". Quando definidas, o app gera as faixas **horizontais** a partir das
  linhas de piso: eixo de laje centrado na cota; fundo de viga logo abaixo e topo de viga logo acima
  da cota (**suposição**, a confirmar com o dono). Pilar entra só por zona do DXF ou desenhada.
- Arredondamento aditivo como no ADR 0006 (0,01 m² por fonte; a soma é a soma dos arredondados).
- Os mesmos números aparecem na tela de áreas e na de quantitativos (mesma função do `core`).

## Em aberto para o dono

- O afastamento é transpasse? (§12 item 2.) E as faixas de viga: onde ficam em relação à cota?
