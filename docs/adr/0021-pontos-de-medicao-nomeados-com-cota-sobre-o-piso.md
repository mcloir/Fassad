# ADR 0021: Pontos de medição nomeados com cota sobre o piso

Status: **proposto** (recomendações aceitas pelo dono). **Emenda** o [ADR 0003](0003-modelo-de-dados-e-arquivo-de-projeto.md)
(modelo, chave do ponto, versão do arquivo), o ADR 0004 (colunas e rótulo da base) e o ADR 0010 (grupos de
medida); **substitui** a regra "onde ficam alvenaria e estrutura" do ADR 0006 e supera em parte o ADR 0016
(deixa de existir uma medida fixa por arame e pavimento). Os valores 1400 mm e 2500 mm são **exemplos** do dono.

## Contexto

Hoje a medida tem duas bases fixas (`alvenaria` e `estrutura`) e a altura do ponto vem do centro da faixa
do pavimento. O dono quer definir, no formulário onde ficam os arames, **a cota de cada ponto de medição
acima do piso do pavimento** (exemplos: alvenaria a 1400 mm, concreto a 2500 mm), poder **inserir quantos
pontos quiser e renomeá-los**, com esses dois por padrão.

## Decisão

- **Modelo:** `Facade.pontosMedicao: { id, nome, alturaMm | null }[]`, de 1 a 8. `alturaMm` é a cota em mm
  acima do piso do pavimento. O perfil traz `levantamento.pontosMedicaoPadrao` (padrão de exemplo: Alvenaria
  1400 mm, Concreto 2500 mm), copiado em cada fachada nova e editável por fachada, com a ação "aplicar a
  todas as fachadas".
- **`Point.base` mantém o nome persistido** (chave `idFachada:idPavimento:idArame:base`, ADR 0003) mas passa
  a ser o **id do ponto de medição**. Em projeto antigo o id continua `alvenaria`. O renome do campo fica
  para refatoração posterior.
- **Regras do esquema:** ids e nomes únicos (uma linha, até 40 caracteres); alturas todas `null` ou todas
  numéricas, `> 0`, `≤ MAX_COORD_MM` e distintas; arames × pavimentos × pontos dentro de `pontosPorFachada`.
- **Aplicabilidade:** o ponto se aplica ao pavimento se `alturaMm ≤ alturaDoPavimento` (ou `null`). Onde não
  se aplica não há campo, linha de planilha nem caixa no formulário. Uma só função no `core`.
- **Zonas:** o limite entre dois pontos aplicáveis é o **ponto médio entre as cotas** (1400 e 2500 dão
  1950 mm), mostrado no mapa. A linha no limite pertence à zona de cima. Zona sem medida fica "sem dado"
  (ADR 0006), nunca 0.
- **Partida d₀:** um valor por fachada, igual para todos os pontos.
- **Alterar a cota** com medidas existentes exige confirmação mostrando a quantidade afetada; remover um
  ponto remove as medidas dele (com confirmação). Nada é apagado em silêncio.
- **Resolvedor único** em `measurement-points.ts`, substituindo `nodeHeights` (`surface.ts`) e
  `nodeHeightMm` (`critical-point.ts`). `nearestMeasuredPoint` passa a medir a distância até o marcador
  (x, y), não à faixa do pavimento.
- **Migração `FORMAT_VERSION` 1 → 2**, pura no `core`, antes do esquema: sem faixa de estrutura e sem
  medida de estrutura gera 1 ponto legado; com faixa ou medida gera 2 pontos legados, todos `alturaMm: null`,
  mantendo `faixaEstruturaMm` e o cálculo antigo **exato** (centro do pavimento). Arquivo v1 que já traga
  `pontosMedicao`, versão maior que 2 e chaves hostis são recusados. O banco local não muda de versão:
  migra em memória e grava v2 na próxima edição. Projeto legado mostra aviso e o botão "Definir cotas";
  o app oferece baixar uma cópia antes de converter.
- **Planilha:** cabeçalho "Ponto de medição" (alias de importação "Base") e coluna "Cota do ponto (mm)"
  (tolerância 0,5 mm). Nome de ponto é texto livre: passa por `neutralize` e não aparece em mensagem de erro.
- **Formulário PDF e foto:** N grupos por folha, rótulo com nome e cota; a chave do campo vem do layout e
  do código, nunca da imagem; teto de folhas por fachada mantido.
- A cota é digitada em **mm** (com dica em m ao lado), rotulada como exemplo onde houver valor de partida.

## Consequências

- Risco alto: toca modelo, planilha, formulário, superfície, extremos, ponto crítico e progresso.
- Projeto antigo gera quantitativos **idênticos** antes e depois da migração (teste de regressão com
  projeto sintético em `samples/legado/`).
- Dois pontos por padrão dobram a coleta; é possível ficar com 1.
- Importação de planilha e foto muda: revisão do `Defender` antes de implementar.

## Testes

1 e 8 pontos aceitos, 0 e 9 recusados; nome de 40 caracteres aceito e de 41 recusado; altura igual à do
pavimento se aplica, `+0,1 mm` não; produto exatamente no limite aceito e `+1` recusado; limite de zona no
ponto médio; ponto sem medida nunca vira 0; v1 e quantitativos idênticos; planilha ida e volta com
cabeçalho novo e antigo (cota divergente por 0,5 mm aceita e por 0,6 mm recusada); fórmulas neutralizadas.
