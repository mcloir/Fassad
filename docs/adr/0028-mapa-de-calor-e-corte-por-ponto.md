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

## Emenda (dono): corte único, relevo, rótulos e ímã

- **Mesmo menu de corte em qualquer ponto**, crítico ou não. O corte do ponto crítico passa a ser um corte
  por ponto como os outros (`m' = m + c`) e, ao aceitar, o Δ é recalculado na hora
  (`Δ = e_min − t_p − c`, com `t_p` do levantamento, sem corte). Com isso a espessura total no ponto
  crítico vale `e_min` (e não mais `e_min − c`, como na emenda do ADR 0022). `scenarioFacade` aplica também
  o corte de `pontoCritico`, então os quantitativos refletem o corte; cenários antigos com corte no ponto
  crítico passam a quantificá-lo. O aviso de divergência entre corte decidido e quantificado deixou de existir.
- **Espessura mínima** em campo próprio (cartão Pontos medidos e tabela), não mais junto do corte; cada valor
  válido recalcula o Δ.
- **Relevo** (valor mostrado): `medição − referência` com sinal, vermelho e negativo na protuberância, verde e
  positivo na reentrância (sinal e cor; `RELIEF_COLORS`).
- **Caixas de marcar:** unidades (mm) nos rótulos da elevação, e todos os valores ou só os destacados.
- **Ímã:** o balão mostra os valores do ponto capturado (distância, relevo, corte, espessura total) e
  permanece depois do clique; sem ponto capturado, vale o balão do lugar sob o cursor.

## Emenda: palco fixo, zoom e quadro de valores com tendência

- A tela passa a ter dois lados em telas largas: os **controles à esquerda**, numa coluna com rolagem vertical própria, e a **elevação com o quadro de valores à direita**, fixos e ocupando a altura útil da janela. O mapa abre ajustado para caber inteiro e pode ser esticado na horizontal (até 2,5 vezes a proporção real) para as etiquetas; botões de ampliar, reduzir e ajustar (`ui/map-fit.ts`).
- O quadro de valores (`MetricsPanel`) compara a Medição com o estado atual e mostra a variação de cada índice em verde (melhorou) ou vermelho (piorou), sempre com seta e sinal (a cor não é a única informação). Sentido bom: menos espessura média, menos corte, mais camada única, menos camada com tela, menos fora do admissível e menos argamassa (`ui/trend.ts`).

## Emenda: faixa da direita inteira para a elevação e ajuda em balão

- A elevação (ou a tabela) ocupa toda a faixa da direita, com a escolha de visualização e de modo do mapa no alto dela. À esquerda, os controles rolam e o quadro de valores fica fixo no canto inferior.
- Os cartões de controle ficaram compactos: o texto explicativo saiu da tela e vai num balão aberto pelo «?» no canto superior esquerdo do cartão (`Help` e `CardTitle`, em `ui/kit.tsx`). Fecha com Esc, clique fora ou novo clique.

## Emenda: o crítico acompanha o ponto mais saliente depois dos cortes

O ponto crítico é sempre o mais saliente da fachada já cortada. Cortar o crítico só reduz o Δ (as demais espessuras caem) enquanto ele continuar o mais saliente; se o corte o tirar desse posto, o posto passa ao novo mais saliente, o Δ é recalculado para que ele fique com a espessura mínima e as espessuras de toda a fachada mudam. O cartão de corte avisa qual ponto assume. Remover o corte devolve o posto. Um crítico escolhido à mão (que não era o mais saliente) não muda sozinho. Código: `routes/criticalFollow.ts` (testado).

## Emenda: crítico sempre automático e registro de alterações

- Regra única: a espessura mínima vai **sempre** para o ponto mais protuberante da fachada já cortada. Saíram «Usar o mais saliente», «Usar o ponto selecionado» e «Remover»: o crítico é sempre calculado (`settleCritical`).
- Cada alteração (corte, remoção de corte, espessura mínima, ajuste livre, troca do crítico e do Δ) entra no **registro de alterações** da tela, gravado com o cenário em `ScenarioFacade.registro` (opcional, até 200 entradas de até 400 caracteres: instante e texto). Digitações seguidas na espessura mínima e no ajuste viram uma só entrada. A Medição nunca é gravada; o registro vai ao salvar como novo cenário.

## Emenda: o quadro de valores compara com a Medição como abre

A coluna «Medição» do quadro de valores é o estado ao abrir a fachada: sem cortes e com o acabamento ancorado no ponto mais saliente (ADR 0023), não o levantamento cru (Δ = 0). Assim, sem alterações a variação é zero e cada corte mostra o seu efeito: cortar protuberâncias reduz o Δ e, com ele, a espessura média e a argamassa. Comparar com o levantamento cru fazia a média «subir» por causa do Δ de ancoragem.

## Emenda: a Medição ancorada também na comparação e na exportação

Na comparação de cenários e na exportação, o lado «Medição» (sem cenário) passa a ser a Medição ancorada (`measurementFacade` e `evaluateScenarioOrMeasurement`, em `packages/core/src/measurement.ts`): sem cortes e com o acabamento no ponto mais saliente com a espessura mínima do perfil. Antes era o levantamento cru (Δ = 0), no qual a fachada inteira aparecia como «corte» e a tela só aparecia nos cenários, o que fazia um cenário com cortes parecer pior (mais tela) do que a base. `evaluateFacade(f, null, …)` continua devolvendo o levantamento cru, para quem precisar dele.

## Emenda: palco desde o topo e tabela em grade

- A tela do mapa ocupa a janela desde o topo: título e resumo da fachada foram para o alto da coluna da esquerda e a faixa da direita (com as escolhas de visualização) começa no topo da página.
- A tabela passou a ser uma grade: linhas são os pavimentos (com a linha de estrutura ou de alvenaria) e colunas são os arames. Cada célula mostra a espessura total (mm) e, abaixo, a variação desde a Medição como abre (`variationMm`: verde se a espessura diminui, vermelho se aumenta, sempre com sinal). Clicar na célula seleciona o ponto para o corte. Código: `routes/PointsTable.tsx` e `routes/gridModel.ts`.
