# ADR 0013: Quantidade de taliscas

Status: aceito, com premissa a confirmar. Fecha o item "Taliscas" do roadmap (PROMPT-APP §4.4).

## Decisão

`taliscaCount` (`packages/core/src/taliscas.ts`) calcula a quantidade pela regra de distância máxima
do **perfil** (`referencias.taliscaHMm` e `taliscaVMm`; os 2 m do README são só exemplo):

- cada arame é uma coluna de taliscas;
- entre dois arames cuja distância passa do máximo horizontal entram colunas intermediárias, o
  mínimo para que nenhum vão fique acima do máximo (distância exatamente no máximo não acrescenta);
- em cada coluna, uma talisca na base e outras a cada `taliscaVMm` no máximo até o topo da fachada;
- total = colunas × taliscas por coluna.

Aparece em Quantitativos, no relatório PDF e na tabela de quantitativos (CSV/XLSX).

## Em aberto para o dono

Se a talisca fica em cada pavimento (e não a cada máximo vertical), se as bordas da fachada além do
primeiro e do último arame levam colunas, e se vãos retiram taliscas. A premissa acima é a mais
simples compatível com o texto do escopo e muda só em `taliscas.ts`.
