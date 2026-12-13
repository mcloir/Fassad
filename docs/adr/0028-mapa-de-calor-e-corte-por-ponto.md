# ADR 0028: Mapa de calor e corte por ponto em Mapa e ajuste

Status: **aceito** (pedido do dono). Estende o [ADR 0022](0022-aba-decisao-ponto-critico-elevacao-cenarios-e-ima.md)
e usa a regra do corte do [ADR 0023](0023-arame-guia-saliencia-e-plano-de-acabamento.md).

## Contexto

O dono quer, em Mapa e ajuste: ver os pontos levantados com a medida do arame e a espessura da fachada em
mapa de calor (mais espesso a mais fino); clicar num ponto e decidir a profundidade do corte nas
protuberâncias (exemplo: partida 150 mm, medida 100 mm, protuberância de 50 mm, corte de 30 mm leva a
130 mm); aceitar e ver o mapa recalculado; e alternar entre modo elevação e modo tabela.

## Decisão

- **Corte por ponto:** `m' = m + c` (a mesma regra do ponto crítico, `distanceAfterCutMm`). O plano de
  acabamento (Δ) **não muda**: a espessura no ponto e em volta sobe. `applyPointCuts` (`point-cuts.ts`,
  puro) devolve a fachada com as medidas cortadas; quantitativos, classes e mapa leem essa fachada.
- **Ponto crítico:** o corte dele continua no cartão "Ponto crítico" (define o Δ). Um corte por ponto
  guardado para o ponto crítico é ignorado, para o corte não valer duas vezes.
- **Persistência:** `cortesPontos` opcional na entrada do cenário (`{ arameId, pavimentoId, base, cortesMm > 0 }`);
  arquivos antigos seguem válidos. `scenarioFacade` aplica os cortes, então os cenários e a comparação
  usam os mesmos números. Salvar continua manual; cortes não salvos contam como "alterações não salvas".
- **Mapa de calor:** novo modo `heat`, padrão da tela, da espessura mais fina (vermelho) à mais espessa (verde), passando por âmbar, sobre a faixa de `t` das células. Cores fixas em `ui/fixed-colors.ts` (pedido do dono: nem todo tema tem verde e vermelho); o mm nos marcadores e a legenda com a escala dão a informação sem depender da cor.
- **Elevação × Tabela:** chave "Visualização". A tabela lista todos os pontos (do arame, relevo, corte e
  espessura total), do mais fino ao mais espesso; a escolha da linha abre o mesmo cartão "Corte no ponto".
- **Aceitar:** o cartão pré-visualiza "depois do corte"; "Aceitar corte" grava o corte no estado de trabalho
  e o mapa recalcula na hora; "Remover corte" (ou zero) desfaz.

- **Medição intocável:** "Medição" (o levantamento, sem cenário) sempre existe e nunca é gravada nem editada. Qualquer mudança nela (corte, Δ, ponto crítico) mostra o aviso, leva o foco ao nome do novo cenário e torna "Salvar como cenário" o botão principal; "Atualizar este cenário" só vale para cenários salvos.

## Consequências

- Os extremos (▲ e ▼) são reclassificados depois de cada corte: as novas protuberâncias aparecem sozinhas.
- O mapa de calor é a única exceção à cor por token do tema; o resto da tela segue o tema.

## Testes

`applyPointCuts` (exemplo do dono 100 para 130 mm; corte zero, negativo, `NaN` e infinito; ponto sem medida
e ponto inexistente; repetido vale o último; ponto ignorado; fachada original intacta), `checkPointCut` nos
limites, e `scenarioFacade` com Δ, corte por ponto e ponto crítico sem contagem dupla.
