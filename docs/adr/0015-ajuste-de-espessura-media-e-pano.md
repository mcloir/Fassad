# ADR 0015: Ajuste de espessura, espessura média, balão no mapa e pano de ataque

Status: ajuste, média e balão **aceitos e implementados**; pano de ataque **proposto**.
Estende o [ADR 0006](0006-superficie-de-controle-mapa-e-quantitativos.md) e o
[ADR 0009](0009-cenarios-plano-de-acabamento-e-comparacao.md).

## Decisão

- **Ajuste (slicer):** soma um Δ a todas as medidas (`t' = t + Δ`, a mesma regra do cenário) sem trocar as
  áreas desenhadas nem gravar nada no projeto. O mapa, as classes (corte, camada única, tela, fora) e a
  argamassa recalculam na hora. Campo de digitação (vírgula decimal) e controle deslizante de 0,5 mm,
  de `−totalMaxima` a `+totalMaxima` do **perfil** (nunca valor fixo); acima disso o valor é limitado.
  Lógica pura em `packages/core/src/slice.ts` (`sliceFacade`, `clampSlice`, `sliceRange`).
- **Espessura média do revestimento:** média de `t` ponderada pela área das células com dado, sem vãos e
  sem "sem dado"; por fachada, por pavimento e do projeto (`thicknessStats`, `combineMeans`). Aparece no
  mapa (tabela do ajuste) e em Quantitativos.
- **Balão no mapa:** ao passar o mouse, janela pequena com classe, pavimento, altura, espessura, medida,
  camadas e quanto remover; o clique continua fixando o ponto no painel completo. Só com mouse; no
  toque vale o clique.

## Proposto: pano de ataque

Fachada nem sempre é feita inteira: a equipe executa por **panos** (faixas da fachada). Um pano seria
uma região retangular (x e y) nomeada, escolhida no mapa, com seus próprios quantitativos, média e
ajuste, somados ao da fachada sem dupla contagem. Em aberto: o pano é só uma seleção de trabalho ou
também guarda estado de execução (a fazer, em andamento, feito)? Os panos podem se sobrepor?
