# ADR 0025: DXF com várias fachadas: escolha por região

Status: **aceito** (pedido do dono, após um desenho de obra com várias fachadas e variações lado a lado
sair misturado na importação).

## Contexto

Um DXF de obra costuma trazer, no mesmo espaço de modelo, as quatro fachadas e variações, mais carimbo
e molduras de folha. O importador (ADR 0007) lia tudo como uma só elevação: largura, pavimentos e vãos
saíam misturados.

## Decisão

- **Espaço papel fora:** entidades com código 67 = 1 (carimbo, molduras de folha) são ignoradas e
  contadas no relatório; antes, estendiam o desenho até a origem.
- **Regiões** (`packages/core/src/drawing-regions.ts`, puro): o desenho é marcado numa grade de ocupação
  (500 células no maior lado), dilatada pelo "vazio mínimo entre fachadas" (fração do maior lado; padrão
  1,5%) e separada em componentes conexas. Blocos com menos de 8 formas (carimbos, legendas) não são
  sugeridos. A marcação tem teto de passos, porque o arquivo é entrada não confiável.
- **Escolha na tela:** com duas ou mais regiões, o app mostra o esboço do desenho inteiro e **nada é
  importado até o usuário marcar uma fachada**: arrastando sobre o esboço, ou tocando numa região
  sugerida. Só as formas cujo centro cai dentro da marcação entram na interpretação.
- O vazio mínimo é ajustável (quatro opções) para separar fachadas coladas; o arrastar cobre o que o
  agrupamento automático não separar.
- Blocos `INSERT` (janelas), textos, hachuras e cotas continuam fora (ADR 0019 segue proposto).

## Verificação

`drawing-regions.test.ts`: três blocos viram três regiões ordenadas; uma fachada só vira uma região;
carimbos pequenos não são sugeridos; filtrar não altera o original; o limite de separação muda o
agrupamento. `dxf.test.ts`: espaço papel ignorado. Evidências: cenário com duas fachadas sintéticas.
