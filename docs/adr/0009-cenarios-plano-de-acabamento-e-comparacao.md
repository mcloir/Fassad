# ADR 0009: Cenários, plano de acabamento e comparação

Status: aceito. Fase 6 do [PROMPT-APP](../PROMPT-APP.md). Usa a superfície do
[ADR 0006](0006-superficie-de-controle-mapa-e-quantitativos.md) e as áreas do
[ADR 0008](0008-areas-desenhadas-e-quantitativo-de-tela.md).

## Decisão

### Modelo

- Um **cenário** (já existia como `{id, nome, observacao}`) ganha `origem` (`levantamento`,
  `duplicado` ou `sugestao`) e `fachadas`: uma entrada por fachada com `fachadaId`, `deltaMm`
  (deslocamento do plano de acabamento da fachada), `deltasPavimento` (ajuste somado ao `deltaMm`
  por pavimento) e `areas` (áreas de decisão do cenário: corte, cheia, tela). Arquivos antigos
  continuam válidos (`fachadas` padrão vazio).
- **Δ:** `t' = t + Δ` (PROMPT-APP §3). Δ positivo avança o plano de acabamento para fora: mais
  espessura. O Δ efetivo de um pavimento é `deltaMm + ajuste do pavimento`. Limite de sanidade de
  |Δ| ≤ 1.000 mm (arquivo hostil), não é norma.
- Fachada sem entrada no cenário: Δ = 0 e **sem áreas de decisão**. "Criar a partir do
  levantamento" copia as áreas da fachada para o cenário; "duplicar" copia tudo.
- O **levantamento** (Δ = 0, áreas da fachada) é a superfície de controle e não é um cenário.
- Validação do projeto: entradas com `fachadaId` existente e único, pavimentos existentes, áreas
  com os mesmos limites de forma das áreas da fachada.

### Avaliação de um cenário

- A superfície do cenário é a da fachada com as medidas deslocadas pelo Δ efetivo do pavimento
  (`m' = m + Δ`, pois `t = m − d₀`). Nenhuma regra de classificação muda: vem do perfil.
- **Exigência do levantamento por célula:** corte onde `t' <` mínimo da camada; tela onde a classe
  é "camadas com tela"; "fora do admissível" onde `t'` passa do total máximo. Camada única não
  exige decisão.
- **Decisão por célula:** a área do cenário que cobre o centro da célula (corte, cheia ou tela).
  Tela de projeto (zonas do DXF e faixas do perfil) conta como tela decidida.
- **Lacunas** por célula: corte não marcado; tela não marcada; fora do admissível (sempre aponta,
  nenhuma área o resolve); **sobras**: corte ou tela marcados onde a exigência não existe. Área
  "cheia" é registrada e somada, mas a classificação não a exige (suposição a confirmar).
- Quantitativos do cenário: os mesmos de `facadeQuantities` e `meshQuantity` sobre a superfície
  deslocada e as áreas do cenário. Totais iguais aos da tela de quantitativos.

### Comparação

- Cenário × levantamento e cenário × cenário, por fachada: diferença de cada quantitativo
  (argamassa, corte, tela, fora do admissível) e **mapa de diferenças** `t'A − t'B` por célula.
  Lista das lacunas de cada lado em regiões retangulares (as mesmas do ADR 0008).

### Plano de acabamento ótimo (sugestão)

- Custo por fachada: `pesoVolume·m³ de argamassa + pesoCorte·m² de corte + pesoTela·m² de tela`,
  pesos do perfil (`otimizacao`; `null` = não definido: a sugestão não roda e diz quais faltam).
  Nenhum peso é inventado.
- Δ varre um intervalo com passo (`passoMm`, `deltaMinMm`, `deltaMaxMm` do perfil, também
  `null` até o dono definir; teto de 400 candidatos). Entre os Δ sem célula acima do máximo total
  escolhe o de menor custo; se todos têm, escolhe o de menos área fora do admissível e avisa.
  Empate: o de menor |Δ|.
- Por pavimento (opcional): com `toleranciaPrumoMm` definido, cada pavimento ajusta até ± a
  tolerância em torno do Δ da fachada, na ordem de baixo para cima, minimizando o custo do próprio
  pavimento. Sem tolerância, só por fachada (pergunta 4 do PROMPT-APP segue aberta).
- A sugestão vira um cenário (`origem = sugestao`) com as áreas de corte e tela geradas das
  regiões automáticas do cenário. Continuidade com esquadrias e juntas **não** entra nesta fase.

## Em aberto para o dono

- Pergunta 4 (Δ por pavimento e tolerância de prumo); se área "cheia" deve ser exigida; faixa e
  passo do Δ; pesos do custo; continuidade com esquadrias e juntas.
