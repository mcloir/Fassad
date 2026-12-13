# ADR 0016: Uma medida por arame e pavimento

Status: aceito (pedido do dono). Substitui, no que toca à base, a decisão de ADR 0003 (ponto único por
arame × pavimento × base) e a faixa de estrutura de ADR 0006.

## Contexto

O formulário de campo trazia, para cada arame e pavimento, dois grupos de 3 caixas (Alvenaria e
Estrutura). O dono não vê necessidade da distinção: a equipe mede **uma distância em mm** por arame e
pavimento.

## Decisão

- O levantamento tem **uma medida por arame e pavimento**: formulário impresso, grade de digitação e
  planilha-modelo (`SURVEY_BASES = ['alvenaria']`). O formulário não imprime rótulo de base.
- O perfil não pede mais a faixa de estrutura; o exemplo e a tela do perfil usam `faixaEstruturaMm: null`.
- O mapa não mostra mais "Base" no ponto inspecionado nem aviso de estrutura ignorada na tela.
- O dado sintético e as amostras em `samples/` têm uma medida por arame e pavimento.

## Compatibilidade

O esquema do arquivo de projeto ainda aceita `base: "estrutura"` e `levantamento.faixaEstruturaMm`, para
abrir projetos antigos sem erro. O motor de superfície continua entendendo a faixa se o campo existir
no arquivo, mas nenhuma tela o preenche. Remover de vez o campo `base` exigiria migração de arquivo (ADR 0003) e fica para quando for necessário.

## Emenda

[ADR 0021](0021-pontos-de-medicao-nomeados-com-cota-sobre-o-piso.md) (proposto) supera em parte esta decisão: o número de medidas por arame e pavimento passa a ser o dos pontos de medição aplicáveis (padrão 2, mínimo 1).
