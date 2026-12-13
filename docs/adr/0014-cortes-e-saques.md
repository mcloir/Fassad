# ADR 0014: Cortes da arquitetura e saques da fachada

Status: **proposto**, aguardando o dono (ver "Em aberto"). Estende o [ADR 0007](0007-projeto-em-dxf-e-proposta-de-arames.md)
(importação do DXF) e o [ADR 0006](0006-superficie-de-controle-mapa-e-quantitativos.md) (superfície de
espessura). Nada disto está implementado.

## Contexto

A fachada tem **saques** naturais da arquitetura: trechos em que a face de projeto avança ou recua em
relação ao plano principal (platibandas, frisos, beirais, jardineiras, recuos de varanda). O prumo do
arame ali varia por projeto, não por erro de execução. Hoje o app assume uma face de projeto plana
(`t = m − d₀`, ADR 0006), então a medida de um arame num saque aparece como espessura fora de faixa
(corte ou fora de tolerância) e é lida como defeito.

O **corte** (seção vertical do projeto de arquitetura) mostra o perfil da fachada: é de onde o app pode
descobrir onde e quanto a face muda.

## Proposta (recomendada)

### Entrada

- O corte entra pelo **mesmo importador de DXF** (`packages/dxf`, mesmos limites e recusas do ADR 0007),
  numa camada de corte mapeada no perfil (`dxf.camadas`, novo elemento `corte`). Entidade lida: polilinha
  aberta do perfil da face, vista de lado (x do desenho = profundidade, y = altura).
- Edição manual: tabela de saques (altura inicial e final, profundidade em mm com sinal) para quem não
  tem o DXF do corte ou quer corrigir o que foi detectado.
- Vários cortes por fachada são permitidos; cada saque guarda a faixa horizontal em que vale (a fachada
  inteira por padrão, ou um intervalo de x).

### Modelo (núcleo, puro)

- Novo na fachada, com valor padrão vazio (arquivos antigos continuam válidos, `FORMAT_VERSION` igual):
  `saques: Array<{ id, yIniMm, yFimMm, xIniMm?, xFimMm?, profundidadeMm, origem: 'corte' | 'manual' }>`.
- A detecção a partir do perfil agrupa degraus do perfil acima de uma tolerância de **sanidade geométrica**
  (não normativa). Forma fora dos limites da fachada é recusada e contada, nunca cortada em silêncio.

### Efeito nos números

- O saque **desloca o plano de projeto na sua faixa**: a espessura passa a ser `t = m − d₀ − profundidade`
  dentro dele. Assim o arame no saque não vira defeito, e as áreas, classes e quantitativos já usam o
  plano correto sem regra nova de exceção.
- O deslocamento soma-se ao `Δ` do cenário (ADR 0009); não o substitui.
- Mapa e relatório marcam a faixa do saque (hachura e legenda, nunca só cor) e as listas de alerta
  dizem "dentro de saque" quando a espessura é normal por causa dele.

## Alternativas descartadas

- **Só ignorar os pontos do saque:** esconde dado real e deixa área sem classe.
- **Só avisar:** mantém números errados nos quantitativos.

## Testes exigidos

Limites exatos da faixa do saque (inclusivo nas duas pontas), profundidade zero, saques que se
sobrepõem, saque fora da fachada (recusado), soma com `Δ`, DXF de corte hostil (mesmos casos do ADR 0007)
e arquivo antigo sem `saques`. Dados só sintéticos, em `samples/`.

## Respostas do dono

1. O corte vem em **DXF adicional**. A **planta baixa** também pode ser importada, com a orientação da
   fachada (para onde está voltada) e por onde passa o corte, para o app posicionar cada corte.
2. Profundidade sempre medida contra o **plano principal** do projeto.
3. O saque pode ser **parcial ou de largura total** (o modelo já tem `xIniMm`/`xFimMm` opcionais).
4. No saque valem **os mesmos condicionantes** do perfil: só o deslocamento muda, não há tolerância própria.

Decisão sobre modelo 3D: **não agora**. O saque como deslocamento do plano por faixa (2,5D) cobre o
que o cálculo precisa; um 3D completo só entraria se a planta baixa mostrar que a fachada tem
dobras que a faixa não descreve. Reavaliar depois da primeira importação real de corte.

## Desdobramentos

[ADR 0017](0017-ponto-critico-define-o-plano-de-acabamento.md) (ponto crítico),
[ADR 0018](0018-profundidade-de-saque-variavel-por-planta.md) (saques por pavimento, profundidade ≥ 0 e
variável em x) e [ADR 0019](0019-blocos-insert-no-importador-de-dxf.md) (blocos no importador).

## Em aberto

- Ordem de implementação: modelo e edição manual de saques primeiro; leitura do DXF do corte e da
  planta baixa depois (precisa de um DXF de corte sintético em `samples/`).
