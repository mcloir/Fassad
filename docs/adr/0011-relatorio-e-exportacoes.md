# ADR 0011: Relatório PDF e exportações (CSV, XLSX, DXF)

Status: aceito. Fase 8 do [PROMPT-APP](../PROMPT-APP.md).

## Decisão

- **Relatório PDF** por fachada, gerado no navegador com o montador de PDF próprio (`packages/forms`,
  `pdf-doc.ts`; sem biblioteca nova, sem metadados). Páginas: resumo (parâmetros do perfil e
  quantitativos), mapa de classes com legenda e hachuras, mapa de espessura com escala de valores e
  tabela de pontos (até 15 páginas por fachada; o CSV traz todos). Papel branco e cores fixas; a cor
  nunca é a única informação. Os mapas são **amostrados em grade fixa** (até 120 × 180): o tamanho do
  PDF não cresce com a resolução do cálculo. Teto de 300 páginas por relatório.
- **Cenário:** o relatório e os quantitativos podem usar um cenário (`evaluateFacade`); o padrão é o
  levantamento.
- **CSV e XLSX** de pontos e de quantitativos, pelos escritores existentes (`@fassad/planilha`), que
  neutralizam fórmulas (`=`, `+`, `-`, `@`) em toda célula de texto. O XLSX não leva autor nem empresa.
- **DXF** (ASCII, AC1015, LWPOLYLINE, mm) por fachada: contorno, pisos, arames, juntas, vãos, zonas de
  tela do projeto e áreas desenhadas, em camadas `FASSAD-…` com cor fixa. Só nomes de camada de
  constantes entram no arquivo; nenhum texto do projeto.
- **Nomes de arquivo neutros** (`fassad-<tipo>-<data local>.<ext>`). Nome de projeto e de fachada só
  aparecem no corpo do relatório.
- A geometria do DXF e as tabelas vêm do `core` (`export.ts`); os adaptadores só gravam.

## Fora do escopo desta fase

Relatório com várias folhas por mapa (a fachada inteira cabe numa folha A4, ampliando o PDF no
visualizador), DXF com texto/cotas e a escolha de escala. Formato e camadas do DXF seguem em aberto
com o dono (§12 item 7).
