# ADR 0017: Ponto crítico define o plano de acabamento

Status: **proposto** (respostas do dono incorporadas; nada implementado). Estende o
[ADR 0009](0009-cenarios-plano-de-acabamento-e-comparacao.md) e o
[ADR 0015](0015-ajuste-de-espessura-media-e-pano.md).

## Contexto

Na prática o engenheiro, com o levantamento de campo, escolhe o **ponto mais saliente** do substrato
(menor espessura `t_p = m_p − d₀`), decide **quanto cortar ali** (`c`) e a **espessura mínima** que quer
nesse ponto (`e_min`). Isso fixa o plano de acabamento, e o resto da fachada herda o resultado. Hoje só
existe o ajuste livre (slicer, ADR 0015), em que o Δ é digitado sem âncora.

## Decisão

- **Fórmula:** `Δ = e_min − t_p − c`; no resto da fachada, `t' = t + Δ` (a regra do cenário e do slicer,
  `sliceFacade`, sem mudança). No ponto, `t'_p = e_min − c`.
- **O ponto crítico é sempre um ponto medido** (arame × pavimento × base). Clicar no mapa **encaixa no
  ponto medido mais próximo**; célula sem medida nunca vira ponto crítico. O app também **sugere** o de
  menor `t` entre os pontos com medida (empate: menor x, depois menor cota; sem medida: sem sugestão).
- **`e_min` é definido pelo usuário** (campo da tela, `0 < e_min ≤ totalMaximaMm`). O valor inicial
  exibido é o mínimo da camada do perfil, só como ponto de partida editável.
- **`c` pertence ao ponto crítico.** Não há área de corte nova: nos demais pontos o corte é **derivado**
  do plano resultante (`t'` abaixo do mínimo, ADR 0006), nunca digitado. Área e volume de corte
  continuam saindo da classificação por célula, sem dupla contagem.
- **Δ fora de ±`totalMaximaMm`** não é limitado em silêncio: a tela mostra o erro com o valor e o limite
  e o Δ não é aplicado. `−0` vira `0`; arredonda a 0,1 mm (como `clampSlice`).
- **Modo do mapa, sem gravar** (como o ajuste): "Ajuste livre" e "Ponto crítico" escrevem o mesmo `delta`
  do mapa; a tela sempre mostra o Δ efetivo e sua origem. Trocar de modo mantém o último Δ.
- `t_p` vem do levantamento (Δ = 0), no plano do saque quando houver ([ADR 0018](0018-profundidade-de-saque-variavel-por-planta.md)).
  O ajuste por pavimento do cenário (`deltasPavimento`) entra na conta (`floorAdjustMm`).
- **Salvar como cenário** (opcional, depois): grava o Δ em `ScenarioFacade.deltaMm` e a origem num campo
  `pontoCritico?` com valor padrão ausente; `FORMAT_VERSION` não muda.

## Interpretação a confirmar

"O usuário define o mínimo" foi lido como: `e_min` é livre e vem do usuário. Falta confirmar o efeito
quando `e_min` é **maior** que o mínimo da camada do perfil: o corte real no ponto (`c`) e o quantificado
pela classificação (até o mínimo do perfil) divergem. Até a confirmação, a tela **avisa a divergência**
e não esconde. Opções: manter o mínimo do perfil na classificação, ou tratar `e_min` como o mínimo de
corte do cenário.

## Testes exigidos

Fórmula básica e com `c = 0`; `t_p = e_min` com `c = 0` dá Δ `0` (não `−0`); `t_p > e_min`; ruído de ponto
flutuante; `floorAdjustMm`; |Δ| igual a `totalMaximaMm` aceito e `+0,1` recusado; `c < 0`, NaN, Infinity e
`e_min` fora da faixa recusados; sugestão do menor `t` (negativo, nulo ignorado, empate, ponto único,
`d₀` da fachada × do perfil); encaixe no ponto medido mais próximo. Só dados sintéticos de `samples/`.

## Ordem

ADR; cálculo do Δ com testes; busca do ponto; tela (cartão irmão do slicer, botão no inspetor, marcador
com forma e rótulo); cenário salvo; faxina. A tela entra no `gerar-evidencias.mjs` (cenários: ponto
definido, Δ fora do intervalo, fachada sem medidas).

## Emenda

[ADR 0022](0022-aba-decisao-ponto-critico-elevacao-cenarios-e-ima.md) (proposto) completa este ADR com a tela, o salvamento em cenário e o ímã, fecha a "Interpretação a confirmar" (classificação segue o perfil e a tela avisa a divergência) e mede o encaixe pela distância ao marcador.
