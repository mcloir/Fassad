# ADR 0007: Projeto em DXF e proposta de arames

Status: aceito. Fase 4 do [PROMPT-APP](../PROMPT-APP.md); estende o modelo do
[ADR 0003](0003-modelo-de-dados-e-arquivo-de-projeto.md) e usa os parâmetros `referencias` e `juntas`
do perfil.

## Contexto

A fachada nasce hoje de dados digitados. O §6 pede importar a elevação em DXF (contorno, pavimentos,
vãos, juntas e zonas de tela), com mapeamento de camadas salvo no perfil, e propor arames. O DXF é
entrada não confiável (CLAUDE.md): limite de tamanho e de entidades, coordenadas validadas, texto do
arquivo nunca interpretado, metadados descartados.

## Decisão

### Leitura (adaptador `packages/dxf`, sem dependência nova)

- Só **DXF ASCII**, escrito à mão (sem biblioteca de terceiros: menos superfície de ataque). **DWG** e
  DXF binário são reconhecidos pela assinatura e recusados com a orientação de converter (ODA File
  Converter ou LibreDWG).
- Entidades lidas: `LINE`, `LWPOLYLINE`, `POLYLINE`/`VERTEX`/`SEQEND` (2D; Z é ignorado). As demais
  (arcos, círculos, splines, blocos, hachuras, textos, cotas) são **ignoradas e contadas** no relatório;
  nenhum texto do arquivo é guardado, só os nomes das camadas (sem caracteres de controle e com até 64
  caracteres). Seções de cabeçalho e metadados são descartadas, exceto `$INSUNITS` (sugestão de unidade).
- Limites: 256 MB (só um teto de segurança: desenhos de obra passam de 20 MB; quem protege a leitura são
  os limites seguintes), 200.000 entidades, 1.000.000 de vértices, 500 camadas. A
  leitura é linear e para no primeiro limite, sem alocar o que ainda não conferiu. Coordenada precisa
  ser finita e até 1e9 unidades de desenho; depois da escala, até o teto de 1.000.000 mm do modelo.
- Mensagens de recusa nunca repetem conteúdo do arquivo.

### Interpretação (núcleo, puro)

- O `core` recebe formas neutras por camada (segmentos e polilinhas), o **mapeamento camada → elemento**,
  a **unidade** (mm, cm ou m) e a **origem**; devolve um _layout_ com relatório. Não conhece DXF.
- Elementos: **contorno** (a caixa dos pontos dá a largura; a origem padrão é o canto inferior esquerdo
  dele, e o usuário pode informar outra, a "base da torre"), **pavimentos** (segmentos horizontais:
  cada cota é uma linha de piso; pavimento é o trecho entre duas cotas vizinhas, e entre a base do
  contorno e o topo), **vãos** (polilinhas fechadas), **juntas** (segmentos verticais, que viram posições
  x) e **zonas de tela** (polilinhas fechadas; entram no modelo para a Fase 5 quantificar).
- Tolerâncias de desenho (1 mm para "horizontal/vertical", 10 mm para juntar cotas e posições
  vizinhas) são constantes de **sanidade geométrica**, não parâmetros técnicos nem normativos.
- Forma fora dos limites da fachada, com vértices demais ou sem área é **recusada e contada** no
  relatório, nunca cortada em silêncio.
- Novo no modelo da fachada: `juntasVerticaisMm` e `zonasTela`, ambos com valor padrão vazio (arquivos
  e registros antigos continuam válidos; o `FORMAT_VERSION` não muda). Novo no perfil:
  `dxf.camadas` (listas de nomes de camada por elemento), vazio por padrão.
- **Aplicar ao projeto:** pavimentos novos reaproveitam o pavimento existente de mesma cota e altura
  (tolerância 1 mm), mantendo nome e medidas; os demais pontos são descartados e a tela mostra
  quantos antes de o usuário confirmar. Arames dentro da nova largura são mantidos.

### Proposta de arames (núcleo, puro)

- Pontos obrigatórios: as duas bordas da fachada, as bordas (esquerda e direita) de cada vão, as
  juntas verticais e os arames **travados**. Entre dois obrigatórios, intermediários igualmente
  espaçados de modo que **nenhuma distância passe de `referencias.taliscaHMm`** (limite inclusivo:
  distância igual ao máximo não pede intermediário).
- **Evitar vãos:** um intermediário que cai dentro da largura de um vão é descartado se as distâncias
  continuarem dentro do máximo; se não, fica e é marcado "sobre vão" na tela (a regra de distância
  vence; nunca some arame necessário em silêncio).
- Pontos obrigatórios a menos de 50 mm de um travado são fundidos nele (o travado vence).
- Passando do limite de arames do modelo, a proposta é recusada com mensagem (espaçamento do perfil
  pequeno demais para a largura), sem truncar.
- **Regenerar:** a proposta é um _plano_ (manter, acrescentar, remover) mostrado antes de aplicar.
  Arame proposto a menos de 1 mm de um existente não travado **mantém** o existente (id e medidas); o
  existente não travado sem correspondente é removido e o plano diz quantas medidas se perdem. Travados
  nunca são removidos nem movidos. Arame criado ou movido à mão fica travado (com chave para destravar).
- A taliscagem **vertical** e as juntas horizontais não entram aqui (Fases 5 e 6).

## Consequências

- Segurança: parser próprio, linear e com limites; coberto por testes de arquivo hostil (tamanho,
  entidades demais, binário, DWG, números inválidos, laços e códigos fora de ordem).
- O desenho de elevação do app (esboço SVG) é novo e serve à pré-visualização do DXF e da proposta.
- Em aberto para o dono: confirmar que "linha de piso" é segmento horizontal nas camadas de pavimento,
  e se vãos vêm como polilinhas fechadas (quatro `LINE` soltas não são reconhecidas).
