# ADR 0022: Aba Decisão: ponto crítico, elevação por espessura total, cenários e ímã

Status: **proposto** (recomendações aceitas pelo dono). **Aceita e completa** o
[ADR 0017](0017-ponto-critico-define-o-plano-de-acabamento.md); ajusta só a localização da interface do
[ADR 0009](0009-cenarios-plano-de-acabamento-e-comparacao.md) e do
[ADR 0015](0015-ajuste-de-espessura-media-e-pano.md) (o ajuste livre vira cartão da aba, sem mudar regra).

## Contexto

O núcleo do ponto crítico existe (`critical-point.ts`) e a grade de levantamento já realça os extremos,
mas não há tela para marcar o ponto mais saliente, definir corte e espessura mínima e ver o efeito na
fachada. O dono quer uma elevação com os pontos medidos mostrando a **espessura total**, cenários salvos
na aba do mapa e um comportamento magnético nos pontos extremos.

## Decisão

- **Elevação = o mapa** (`MapCanvas`) com marcadores sobre a imagem, por forma e não só por cor: ● medido,
  ▲ saliente (1 a 3), ▼ reentrância (1 a 3), ◆ crítico. Área de clique de pelo menos 24 px.
- **Valor exibido = espessura total planejada `t'`** do cenário ativo (`t + Δ + ajuste do pavimento`; no
  ponto crítico `e_min − c`), com chave "Espessura total | Medida bruta | Nenhum". A classe usa as mesmas
  funções do `core` (`decision.ts`), sem segunda regra. Rótulo sempre para crítico, extremos e selecionado;
  os demais com afinamento. Uma tabela de pontos é a alternativa acessível completa.
- **Extremos:** os 3 mais salientes e as 3 maiores reentrâncias valem entre todos os pontos juntos, com
  filtro por ponto de medição (ordenados por `t` do levantamento, Δ = 0).
- **Ponto crítico (ADR 0017):** seleção por marcador, linha da tabela ou "Usar o mais saliente"; clique
  fora de marcador encaixa no mais próximo, sem limite. Campos `c` (padrão 0) e `e_min` (valor de partida:
  mínimo da camada do perfil). Resultado em texto `Δ = e_min − t_p − c`; erro de `criticalDelta` mostrado
  com valor e limite, e o Δ não é aplicado.
- **Interpretação fechada do ADR 0017:** se `e_min` for maior que o mínimo da camada do perfil, a
  classificação segue o perfil e a tela **avisa** a divergência entre o corte decidido e o quantificado.
- **Cenários na aba:** o estado de trabalho (`Δ`, `pontoCritico?`) é aplicado sobre o cenário ativo.
  Salvar é **manual** ("Salvar como cenário", "Atualizar este cenário", "Duplicar"), com aviso em texto de
  alterações não salvas. `pontoCritico` (`{ arameId, pavimentoId, base, cortesMm, espessuraMinimaMm }`) é
  opcional no esquema; referência a ponto removido é ignorada (a tela mostra "ponto removido").
- **Ímã** (função pura `snapTarget`): distância euclidiana em px até o centro do marcador, raio de **24 px**
  inclusivo, histerese (solta além de 1,25 × o raio), empate por menor `t`, depois x, depois cota. O cursor
  nativo não se move: aparece anel e dica. Toque usa a área ampliada, sem hover. Teclado: com a chave
  ligada as setas saltam ao marcador vizinho (`neighborPoint`), Enter seleciona, Esc libera.
- **Acessibilidade do ímã:** chave visível com `aria-pressed`; Alt segurado desliga na hora; sem animação
  (respeita `prefers-reduced-motion`); `aria-live="polite"` anuncia só a seleção; contraste do anel de pelo
  menos 3:1 no claro e no escuro (`ui/theme.test.ts`).

## Consequências

- Passa o ADR 0017 de proposto a aceito, com a métrica do encaixe por marcador (depende do
  [ADR 0021](0021-pontos-de-medicao-nomeados-com-cota-sobre-o-piso.md)).
- `MapCanvas` e `MapPage` são divididos antes de crescer (limite de 500 linhas).
- Zoom e pan seguem fora do escopo (ADR 0006); fica como pressão futura com muitos pontos.

## Testes

`plannedThicknessMm` (`t + Δ + ajuste`; crítico `e_min − c`); `snapTarget` no raio exato incluído e `+ε`
excluído, histerese, empate, lista vazia e entradas `NaN`/`Infinity`; `neighborPoint` nas 4 direções e sem
vizinho; `nearestMeasuredPoint` com 2 pontos no mesmo pavimento; salvar e reabrir cenário com ponto crítico;
referência removida ignorada e projeto ainda válido.

## Emenda (BOSS, rodada 7)

Antes de aplicar o Δ, o ponto crítico mostra `t + Δ` como os demais pontos (e não `e_min − c`), para a
tabela e o mapa não misturarem planos diferentes. O alvo `e_min − c` fica no cartão do ponto crítico e
passa a ser o valor exibido quando o Δ é aplicado (`t + Δ = e_min − c`).

## Emenda (dono): as áreas ficam em Mapa e ajuste

A tela separada "Áreas de decisão" deixa de existir. Desenhar, aceitar e editar áreas de corte, camada
única e tela agora é a visão **"Áreas de corte e tela"** de Mapa e ajuste, ao lado de "Mapa e pontos"
(chave "Exibir"). Com um cenário ativo no cartão Cenário, as áreas editadas são as do cenário (ADR 0009);
sem cenário, as da fachada. O ajuste, o ponto crítico e o cenário escolhido continuam ao trocar de visão.
Os endereços antigos (`/decisao/areas/…`, `/fachadas/…/areas` e as áreas de cenário) abrem o mapa da
fachada.

## Emenda (dono): a visão "Áreas de corte e tela" foi removida

O dono a considerou sem uso. Mapa e ajuste volta a ter só o mapa e os pontos (elevação e tabela, ADR 0028). As áreas já gravadas nas fachadas e nos cenários continuam valendo nos quantitativos; só a tela de desenho e edição saiu.
