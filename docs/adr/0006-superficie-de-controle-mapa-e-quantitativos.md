# ADR 0006: Superfície de controle, mapa e quantitativos básicos

Status: aceito. Fase 3 do [PROMPT-APP](../PROMPT-APP.md); usa os parâmetros do
[ADR 0003](0003-modelo-de-dados-e-arquivo-de-projeto.md) e a contagem de pontos do
[ADR 0004](0004-levantamento-por-planilha-e-digitacao.md).

## Contexto

O §4.3 pede a interpolação do levantamento (bilinear, sem extrapolar além dos arames das bordas) e o
§4.4 os quantitativos por classe, pavimento e fachada; o §8 deixou em aberto o método de interpolação
e "SVG × canvas". O modelo guarda, por arame e pavimento, uma medida em alvenaria e outra em
estrutura, mas **não diz onde, dentro do pavimento, fica cada uma**.

## Decisão

### Malha

- Malha **não uniforme**: cortes a cada `calculo.resolucaoMm` do perfil, mais as posições dos arames,
  os limites de cada pavimento e o limite da faixa de estrutura. Assim cada célula cabe em um só
  pavimento e em uma só base, e as áreas por pavimento somam exatamente a da fachada.
- O número de células respeita `calculo.tetoCelulas`; sem valor no perfil vale um teto de proteção do
  app (2.000.000, não é parâmetro técnico). Passando do teto, o passo engrossa e a tela avisa o passo
  usado. A espessura vale no **centro da célula**; para a interpolação bilinear isso dá o valor médio
  exato da célula, então o volume `t × área` também é exato.

### Onde ficam alvenaria e estrutura (parâmetro novo, a confirmar com o dono)

- Novo campo do perfil: `levantamento.faixaEstruturaMm`, a altura da faixa de estrutura (viga, laje)
  **na base de cada pavimento**, a partir da cota. A estrutura vale nessa faixa; a alvenaria, no resto.
  O gerador sintético já media a estrutura a 150 mm da cota, coerente com o exemplo de 300 mm.
- É valor de **exemplo, não norma** (300 mm no perfil de exemplo, rotulado assim na tela). `null` =
  sem faixa: o mapa usa só a alvenaria e a tela avisa que há medidas de estrutura ignoradas.
- Perfis gravados antes do campo leem como `null`; nada migra. A pergunta 5 do §12 (quantos pontos por
  arame e pavimento) segue em aberto e este parâmetro é a resposta provisória para "onde".

### Interpolação

- Bilinear entre os arames e os pavimentos, **separada por base**. O nó de cada pavimento fica no
  centro da sua faixa (estrutura: metade da faixa; alvenaria: centro do restante). Acima do último nó
  ou abaixo do primeiro, mantém o valor; horizontalmente, fora do primeiro e do último arame é "sem
  dado" (sem extrapolar).
- **Ponto sem medida nunca vira zero:** as células que dependem dele ficam "sem dado" (lacuna no
  mapa). Mais honesto que preencher; o custo é que uma medida faltando apaga as células vizinhas.
- Isolada em `packages/core/src/surface.ts`, para o método poder ser trocado.

### Classes, camadas e quantitativos

- Classe por `classifyThickness` (limites inclusivos no teto), com os limites do perfil. Composição
  (`layers.ts`): uma camada; ou cheia + final com a final no alvo do perfil e a tela no meio dela. Se
  a cheia não cabe entre o mínimo e o máximo de uma camada, o ponto é sinalizado (`feasible`).
- Quantitativos (`quantities.ts`), em m² e m³, por pavimento, fachada e projeto: área por classe, sem
  dado, vãos, **área revestível = fachada − vãos = soma das classes + sem dado**; argamassa (única,
  cheia, final), volume de corte até o mínimo da camada, tela por espessura **sem transpasse nem perda**,
  arames (quantidade e comprimento: base ao topo). Vãos entram por polígono, pelo centro da célula.
- **Fonte única:** o mapa, a legenda e a tela de quantitativos chamam as mesmas funções, então os
  números são iguais em todas as telas. Tela de projeto, transpasse, perda, rolos, taliscas e
  cenários ficam para as Fases 5 e 6.

### Desenho

- **Canvas** para as células (milhares por fachada) e HTML sobreposto para rótulos de arame e
  pavimento e para o ponto inspecionado; zoom e pan ficam para depois. As cores vêm das variáveis do
  tema: novas `--color-series-1…5` (séries do guia, seção 3), lidas por `getComputedStyle`; nunca
  hexadecimal no código. O canvas redesenha ao trocar tema ou modo.
- Cor nunca é a única informação: cada classe tem **cor + hachura + rótulo na legenda** (corte
  `///`, camada única lisa, tela em xadrez, fora do admissível `\\\`, sem dado pontilhado, vão com
  contorno). O mapa de calor usa uma rampa de uma cor (neutro claro → destaque) com legenda em mm.
- Inspeção por clique ou setas do teclado (Shift = passo maior): posição, pavimento, base, medida,
  espessura, classe, camadas e profundidade da tela.

## Consequências

- Perfil ganha `levantamento.faixaEstruturaMm`; tela de perfil ganha o campo.
- Novas telas: Mapa (`/projetos/:id/fachadas/:id/mapa`) e Quantitativos (`/projetos/:id/quantitativos`).
- Testes cobrem limites exatos das classes, interpolação, borda sem arame, lacuna, vãos, faixa de
  estrutura, teto de células e a soma por classe = área revestível.
- Aberto ao dono: a faixa de estrutura (e se há mais de uma medida por pavimento), e se a lacuna deve
  ser preenchida pelo vizinho mais próximo em vez de ficar "sem dado".

## Emenda

[ADR 0021](0021-pontos-de-medicao-nomeados-com-cota-sobre-o-piso.md) (proposto) substitui a regra de onde ficam alvenaria e estrutura por zonas entre pontos de medição (ponto médio entre cotas); o texto acima vale como modo legado.
