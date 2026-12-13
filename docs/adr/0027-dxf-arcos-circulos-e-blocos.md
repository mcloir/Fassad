# ADR 0027: DXF, arcos, círculos e blocos

Status: aceito. Complementa o [ADR 0007](0007-projeto-em-dxf-e-proposta-de-arames.md), que listava só
`LINE`, `LWPOLYLINE` e `POLYLINE` como entidades lidas.

## Contexto

Elevações reais têm esquadrias e peitoris desenhados com arcos e blocos (`INSERT`). O leitor ignorava
essas entidades, e a fachada importada ficava incompleta em relação ao desenho aberto no CAD. O DWG
continua não lido (precisa converter para DXF ASCII).

## Decisão

- **ARC e CIRCLE** viram polilinhas com segmentos de 1° (constante de sanidade geométrica, não norma; a flecha máxima é r·(1 − cos 0,5°) ≈ 0,0000381·r, ou 0,19 mm num raio de 5 m);
  o círculo é um polígono fechado de 360 lados. Raio não positivo ou arco sem abertura é ignorado e
  contado. Contam em `approximatedArcs`.
- **INSERT** é expandido com ponto-base do bloco, escala em x e y (negativa espelha), rotação e ponto de
  inserção. Entidade na camada `0` dentro do bloco herda a camada do INSERT, como no CAD.
- **BLOCKS** passa a ser lida. Blocos anônimos (`*…`: cotas, hachuras associativas, espaços) não são
  guardados; um INSERT para eles é contado como ignorado. Entidades sem forma (hachura, texto) dentro de
  um bloco só entram na contagem de ignoradas quando o bloco é inserido.
- **Não suportados, ignorados e contados:** matriz de inserções (`MINSERT`, código 70 > 1), espelho por
  extrusão (código 230 < 0) em ARC, CIRCLE e INSERT, bloco inexistente, escala zero.
- **Limites (entrada não confiável):** aninhamento máximo de 8 níveis (além disso o INSERT é ignorado, o
  que cobre bloco que se insere a si mesmo); cada forma expandida e cada INSERT aninhado contam como
  entidade, então uma explosão de blocos para no teto de 200.000 entidades e recusa o arquivo; as
  entidades da seção BLOCKS têm contagem própria com o mesmo teto (o cabeçalho de cada bloco conta);
  vértices continuam em 500.000 e coordenadas em 1e9 depois da transformação; escala ou raio inválidos
  recusam o arquivo. Mensagens de recusa não repetem conteúdo do arquivo.
- Nenhum texto do arquivo é guardado além dos nomes de camada; nomes de bloco só servem de chave e são
  limpos como nomes de camada.

## Consequências

- Hachuras continuam fora (o contorno vem das linhas); `ATTRIB`, `TEXT` e cotas também.
- `approximatedArcs` agora também conta arcos e círculos. O texto do relatório mudou de acordo.
