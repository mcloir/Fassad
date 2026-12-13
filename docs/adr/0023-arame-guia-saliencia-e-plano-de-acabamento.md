# ADR 0023: Arame guia, saliência e plano de acabamento ancorado

Status: **aceito** (correção de conceito pedida pelo dono). Esclarece o glossário do
[PROMPT-APP](../PROMPT-APP.md) (§3, §12 pergunta 1) e completa o
[ADR 0017](0017-ponto-critico-define-o-plano-de-acabamento.md).

## Contexto

O glossário descrevia `d₀` como o afastamento do arame "em relação à face de projeto (plano de
acabamento)", o que sugeria que o acabamento padrão é a referência. Na prática de obra:

- o arame guia fica a `d₀` (ex.: 150 mm, definido pelo usuário) da **referência** (cabeça ou base da
  fachada); a equipe lê a distância `m` do arame até a alvenaria e até a estrutura;
- `m < d₀`: **saliência** do substrato em relação à referência; `m > d₀`: **reentrância**;
- o revestimento **não** é a referência: ele é definido a partir do **ponto mais saliente**, com uma
  espessura mínima sobre ele; cortar esse ponto (afastá-lo do arame) reduz a massa no resto da fachada.

## Decisão

- Vocabulário: `d₀` = distância do arame guia à referência; `m` = distância do arame ao substrato; desvio
  `m − d₀` (negativo = saliência, positivo = reentrância).
- Plano de acabamento a `F = d₀ − Δ` do arame; espessura em qualquer ponto: `t' = m − F = (m − d₀) + Δ`.
  É a mesma regra do cenário (`t' = t + Δ`): **nenhum número muda**; muda o que a tela diz.
- O plano de acabamento decidido é o do ponto crítico: `Δ = e_min − (m_p − d₀) − c` (ADR 0017); o corte
  `c` leva a medida do ponto a `m_p + c`.
- Duas leituras da mesma fachada: **pelo arame** (distância ao arame, medida do substrato e `F` do
  acabamento) e **pela argamassa** (espessura total `t'`). A chave de valor do mapa passa de "Medida
  bruta" a "Distância ao arame".
- Funções puras em `packages/core/src/wire-plane.ts`: `reliefDeviationMm`, `reliefKind`,
  `finishDistanceMm`, `mortarFromWireMm`, `distanceAfterCutMm`.

## Verificação

Exemplo do dono nos testes (`wire-plane.test.ts`): `d₀ = 150`, saliência 100, ponto mais fundo 170,
mínimo 20 mm. Sem corte: `Δ = 70`, acabamento a 80 mm do arame, 90 mm no fundo. Cortando 40 mm: medida
vai a 140, `Δ = 30`, acabamento a 120 mm, 50 mm no fundo.

## Estado inicial

Sem cenário carregado, a aba Decisão abre com o acabamento ancorado no ponto medido mais saliente
(corte 0, espessura mínima do perfil), aprovado pelo dono. Sem medidas, ou se o Δ passar do intervalo do
perfil, abre com Δ = 0. Escolher "nenhum cenário" volta a esse estado; o Δ e o ponto crítico seguem
editáveis e só são gravados ao salvar.
