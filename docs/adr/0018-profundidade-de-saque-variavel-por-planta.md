# ADR 0018: Saques por pavimento a partir da planta, com profundidade variável em x

Status: **proposto** (respostas do dono incorporadas; nada implementado). Detalha o
[ADR 0014](0014-cortes-e-saques.md) (cortes e saques).

## Contexto

A elevação dá largura, pavimentos, vãos e juntas, mas não a profundidade. A profundidade vem da
**planta baixa** (avanços e recuos por faixa de x) e dos **cortes** (faixas de y). O arquivo de projeto
é 2D: o modelo 2,5D do ADR 0014 continua valendo, sem 3D.

## Decisão

- **Sinal:** todas as superfícies ficam do arame para trás, então a profundidade é **sempre ≥ 0**
  (0 a n mm), e `t = m − d₀ − profundidade`. Valor negativo é recusado.
- **Perfil em x:** a profundidade de um saque é constante ou uma **polilinha de pontos** `(xMm,
profundidadeMm)` interpolada linearmente (cobre parede inclinada). Mínimo de 2 pontos, x estritamente
  crescente e dentro do saque, teto de pontos e de profundidade de **sanidade** (não normativos, a fixar
  na implementação). **Parede curva não é tratada por enquanto**: arco continua virando corda e contado.
- **Planta atrelada a pavimentos:** o usuário informa **a quais pavimentos cada planta corresponde**. Se
  houver mais de uma planta, importa **mais de um DXF** e atrela cada um ao seu conjunto de pavimentos.
  Cada saque guarda os pavimentos em que vale, além de `xIniMm`/`xFimMm` e da altura.
- **Cortes** seguem o ADR 0014 (faixas em y, largura parcial ou total).
- **Sobreposição** de saques no mesmo ponto: **recusada na validação** até o dono definir a composição
  (relaxar depois não invalida arquivos; apertar invalidaria).
- **Efeito nos números:** depois da interpolação, por célula: `t = m_interp − d₀ − depthAt(cx, cy)`
  (descontar nos nós suavizaria um degrau real). A malha ganha quebras nas pontas dos saques e em cada x do
  perfil, para o centro da célula ser exato; a soma das áreas por classe não muda.
- **Edição manual** (tabela de saques) antes da importação; importar planta e corte mostra um **plano de
  impacto antes de aplicar** (padrão de `layout-apply`). O usuário aponta a linha de referência do plano
  principal e a direção da fachada, lida do marcador da planta quando existir.
- Mapa e relatório marcam o saque com hachura e legenda (cor nunca é a única informação); alertas dizem
  "dentro de saque".

## Em aberto

Como compor saques sobrepostos (planta × corte); o app deduz a linha de referência ou o usuário a aponta
(recomendado: o usuário aponta); limite de pontos por perfil.

## Testes exigidos

Faixa inclusiva nas duas pontas (x e y); profundidade 0 equivale a sem saque; valor exato em cada ponto,
no meio do segmento e fora das pontas; pontos fora de ordem, x repetido, profundidade negativa ou NaN
recusados; saque fora da fachada recusado e contado; soma com Δ do cenário e do ponto crítico; planta
atrelada ao pavimento certo e só a ele; arquivo antigo sem `saques` abre igual; soma das áreas por classe
igual à área revestível. Dados só sintéticos.
