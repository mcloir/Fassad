# Defeitos apontados pelo BOSS

Registro das rodadas do ciclo executor × BOSS (ver `CLAUDE.md` e
[ADR 0001](docs/adr/0001-processo-de-desenvolvimento.md)). Uma seção por tarefa; dentro dela, uma por rodada.
Riscos aceitos pelo usuário após o `Defender` ou o `Eren` também são registrados aqui.

**Este arquivo é público: nunca cite nome de cliente, obra ou dado de projeto real.**

Modelo:

```
## <tarefa> — AAAA-MM-DD

### Rodada 1
| id | severidade | onde | defeito | decisão |
| -- | ---------- | ---- | ------- | ------- |
| D1 | alta | Mapa de espessura · cheio · desktop | … | corrigido / adiado pelo usuário |

Resultado: REPROVADO | APROVADO
```

## Fase 1 — Projetos, fachadas, pavimentos e perfil — 2026-12-12

### Rodada 1

Triagem: textos "Vazio: a definir." e a nota do afastamento entre telas no perfil, ambos
intencionais (PROMPT-APP §5 e §12, item 2); mantidos.

| id  | severidade | onde                           | defeito                                              | decisão                                          |
| --- | ---------- | ------------------------------ | ---------------------------------------------------- | ------------------------------------------------ |
| D1  | media      | Fachada · celular · pavimentos | lixeira pequena, na linha de baixo, linhas altas     | corrigido                                        |
| D2  | media      | Projetos · cheio               | cópia importada com o mesmo nome do original         | corrigido (sufixo "(cópia)")                     |
| D3  | minor      | Projeto · celular              | nome cortado no campo ao lado de "Renomear"          | corrigido                                        |
| D4  | minor      | Projeto, Fachada, Perfil       | "Projetos" não destacado na barra nas telas internas | corrigido                                        |
| D5  | minor      | Perfil · Referências e juntas  | campos sem separador de milhar                       | mantido: num campo, "2.000" seria lido como 2 mm |

Resultado: REPROVADO (o BOSS escreveu APROVADO, mas havia 2 defeitos médios)

### Rodada 2

Triagem: "-10 mm" na espessura (medida abaixo da partida); repetido pelo BOSS como D1.

| id  | severidade | onde                                 | defeito                                              | decisão                                                                       |
| --- | ---------- | ------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| D1  | media      | Espessura · medida abaixo da partida | "-10 mm" sem explicar o sinal                        | corrigido: o resultado de corte diz quanto remover e explica o valor negativo |
| D2  | minor      | Perfil · Referências e juntas        | sem separador de milhar nos campos                   | mantido (ver rodada 1, D5)                                                    |
| D3  | minor      | Projetos · cheio                     | cópia e original com dados iguais; sem ação na linha | mantido: o sufixo "(cópia)" distingue; excluir fica na tela do projeto        |

Resultado: REPROVADO (o BOSS escreveu APROVADO, mas havia 1 defeito médio)

### Rodada 3

Triagem: título "Espessura em um ponto" repetido na tela (corrigido); "-10 mm" já explicado na tela.

| id  | severidade | onde                          | defeito                                                | decisão                                                 |
| --- | ---------- | ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------- |
| D1  | media      | Fachada · pavimentos          | cotas com casas decimais diferentes ("21 m", "32,6 m") | corrigido: cota e altura na lista sempre com duas casas |
| D2  | media      | Perfil · Cálculo e otimização | pesos e teto de células sem unidade nem explicação     | corrigido: "(relativo)", "(quantidade)" e dicas         |
| D3  | minor      | Perfil · Referências e juntas | sem separador de milhar                                | mantido (ver rodada 1, D5)                              |
| D4  | minor      | Projetos · cheio              | ordem dos projetos de mesma data muda entre telas      | corrigido: desempate pelo nome                          |
| D5  | minor      | Perfil · Salvar desabilitado  | sem explicar por que está desabilitado                 | corrigido: "Nenhuma alteração para salvar"              |

Resultado: REPROVADO (o BOSS escreveu APROVADO, mas havia 2 defeitos médios)

### Rodada 4

Triagem: nenhum achado objetivo.

| id  | severidade | onde                           | defeito                                     | decisão                          |
| --- | ---------- | ------------------------------ | ------------------------------------------- | -------------------------------- |
| D1  | minor      | Fachada · pavimentos           | altura escrita duas vezes (campo e legenda) | corrigido: legenda só com a cota |
| D2  | minor      | Espessura                      | não diz se acompanha o perfil do projeto    | corrigido: "calculadora avulsa"  |
| D3  | minor      | Perfil · limites fora de ordem | o campo mínimo não fica marcado             | corrigido                        |

Resultado: APROVADO

## Fase 1 — revisão de segurança — 2026-12-12

- Defender (código): SEGURO na rodada 1, sem achados.
- Eren rodada 1: 1 achado baixo (`cabecalhos-sem-csp-frame`: servidor de desenvolvimento sem CSP e
  sem proteção contra moldura). Corrigido: CSP própria do dev (só as aberturas do HMR),
  `frame-ancestors 'none'` e `X-Frame-Options: DENY` no dev e no preview, com teste.
- Eren rodada 2: RESISTIU. Fica registrado, como endurecimento futuro, o `'unsafe-inline'` em
  `script-src` só no servidor de desenvolvimento (exigência do HMR do Vite; o build não tem).

## Fase 2 — Levantamento de campo (planilha, importação e grade) — 2026-12-12

Tarefa nova (porte grande), liberada pelo usuário ao pedir a Fase 2.

### Rodada 1

Triagem: cabeçalho "Pavimento" sobre colunas de arame na grade.

| id  | severidade | onde                             | defeito                                                    | decisão                                                                                     |
| --- | ---------- | -------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| D1  | alta       | Projeto · cartão de levantamento | totais contradizem o cabeçalho (1.056 contra 1.080 pontos) | corrigido: "ponto" passa a ser arame × pavimento × base em todo o app (`summarize`)         |
| D2  | alta       | Conferência da planilha          | números não fecham, sem explicar linhas que faltam         | corrigido: novas, mudam, iguais, em branco, recusadas, pontos fora da planilha e sem medida |
| D3  | média      | Grade                            | colunas cortadas sem indicar rolagem                       | corrigido: aviso de rolagem e contagem de arames e pavimentos                               |
| D4  | média      | Grade                            | mensagem de erro longe da célula                           | corrigido: mensagem acima da tabela, com pavimento e arame                                  |
| D5  | média      | Medidas gravadas                 | confirmação sem resumo                                     | corrigido: novas, mudaram, iguais e pontos que continuam sem medida                         |
| D6  | minor      | Grade                            | cabeçalho da primeira coluna e ajuda densa                 | corrigido: "Pavimento / arame"; ajuda mantida (atalhos de teclado)                          |

Resultado: REPROVADO

### Rodada 2

Triagem: mensagem posicional "Fachada 1 › arame 14" ao repetir rótulo de arame; "-10 mm" (já explicado na tela).

| id  | severidade | onde                      | defeito                                        | decisão                                                                               |
| --- | ---------- | ------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| D1  | média      | Fachada · novo arame      | mensagem com posições, no topo, longe do campo | corrigido: validação local de rótulo e posição repetidos, com mensagem junto ao campo |
| D2  | média      | Grade · celular           | coluna fixa larga cobre os primeiros arames    | corrigido: coluna fixa mais estreita, campos menores, rolagem respeita a coluna fixa  |
| D3  | minor      | Conferência               | avisos em azul parecem links                   | corrigido: "Atenção:" em destaque, com filete lateral                                 |
| D4  | minor      | Fachada · lista de arames | N12, N14, N13 (lista segue a posição)          | mantido: a ajuda diz "da esquerda para a direita"; o rótulo é escolha do usuário      |

Resultado: REPROVADO

### Rodada 3

Triagem: sem achado novo ("-10 mm" já explicado na tela).

| id  | severidade | onde                  | defeito                                     | decisão                                                            |
| --- | ---------- | --------------------- | ------------------------------------------- | ------------------------------------------------------------------ |
| D1  | minor      | Grade · celular       | rótulo do pavimento quebra em 3 ou 4 linhas | aceito: coluna estreita de propósito para sobrar espaço aos arames |
| D2  | minor      | Projeto · erro de CSV | mensagem vermelha solta, sem bloco          | aceito: segue o padrão `ErrorText` das demais telas                |

Resultado: APROVADO

### Fase 2 — Defender (3 rodadas) e arquiteto

- Rodada 1: `dos-aplicar-levantamento-quadratico-01` (média) e `samples-liberacao-ampla-01` (baixa). Corrigidos: `applySurvey` linear com índice por chave, teto de arames × pavimentos × bases por fachada, lista nominal de `samples/` com teste.
- Rodada 2: a lista nominal ainda não estava aplicada (edição perdida); reaplicada.
- Rodada 3: **SEGURO**.
- Arquiteto: 13 achados (A1–A13) tratados na faxina, em commit separado.

### Teto de medida plausível no perfil (ADR 0005)

- Resolve o achado `medida-implausivel-aceita-importacao` (Eren, média): campo `levantamento.medidaMaximaMm` no perfil (exemplo: 500 mm, rotulado como exemplo), aplicado na importação e na grade.
- Defender rodada 1: **SEGURO**, sem achados.
- Eren não foi rodado de novo (o usuário pediu para parar ao terminar): o achado fica **a confirmar** numa próxima rodada.
- BOSS não rodou: a trava de 90 minutos da tarefa disparou (244 min). Só o usuário libera mais rodadas.

## Fase 3 — Superfície de controle, mapa e quantitativos (ADR 0006)

Ciclo liberado pelo usuário ao iniciar a Fase 3 (nova tarefa, porte grande).

### BOSS (3 rodadas)

- Rodada 1: REPROVADO (1 alta, 5 médias, 1 minor): tabela de quantitativos cortada no celular; mapa pequeno e rótulos sobrepostos; legenda de espessura sem limites; "fora do admissível" parecido com "camada única"; vão invisível no tema escuro. Corrigidos: lista em vez de tabela no celular, rótulos curtos e espaçados, limites do perfil na legenda, hachura própria, tinta do tema nas hachuras.
- Rodada 2: REPROVADO (4 médias, 3 minor): mapa de espessura pequeno, legenda estreita, desenho borrado, soma arredondada que não fechava. Corrigidos: tamanho pelo CSS e desenho na resolução do aparelho; legenda em coluna; áreas e volumes arredondados e somados em cascata (pavimentos → fachada → projeto).
- Rodada 3: **APROVADO** (4 minor aceitos): legenda de espessura sem marcas na barra; cartão de inspeção vazio alto; linha de arames só por fachada; desenho pequeno no celular.

### Defender (2 rodadas)

- Rodada 1: 6 achados (dos-vaos-bbox-01, dos-eixos-teto-01 alta; dos-projeto-inteiro-sincrono-01, dos-rampa-fillrect-01 média; abuso-canvas-proporcao-01, pavimentos-sobrepostos-nan-01 baixa). Corrigidos: varredura de vãos com orçamento de trabalho, eixos por contagem (passo mínimo 1 mm, teto de células até 4 milhões), teto de células por projeto dividido entre as fachadas, rampa em 64 faixas, limites do canvas e proporção, denominador protegido.
- Rodada 2: **SEGURO**.

### Arquiteto

- 11 achados (A1 a A11); ficam para a faxina da Fase 3, em commit separado (prioridade A1: dividir `buildSurface`).
- Faxina: A1 feito (`buildSurface` dividida em `emptySurface`, `columnInterpolation` e `bilinear`, sem mudar números). A2 a A11 seguem para a próxima faxina.

### Eren (1 rodada)

- **RESISTIU**, cobertura parcial: não montou arquivos maliciosos nem exportações, e não testou o teto de medida plausível ao digitar. O achado `medida-implausivel-aceita-importacao` segue **a confirmar**.

## Fase 4 — Projeto em DXF e proposta de arames (ADR 0007)

### BOSS (rodada 4; a rodada 5 foi barrada pela trava do ciclo)

- Rodada 4: REPROVADO (1 alta, 3 médias, 1 minor). Corrigidos: nomes de camada quebrando no celular (grade em coluna), "arames mantidos" sem explicação (texto "já na posição proposta ou travados"), zona de tela quase invisível (hachura proporcional ao desenho, com contorno), rótulos misturados após aplicar a proposta (renumeração da esquerda para a direita no padrão existente). O sufixo "(cópia N)" do nome do projeto vem do script de evidências, que recria o projeto de exemplo; não é defeito do app.
- **Trava:** "2 rodadas seguidas sem reduzir críticas e altas". Não liberada (só o usuário libera). As correções não passaram por nova rodada do BOSS: **pendente de arbitragem** (ver `PENDENCIAS.md`).

### Defender (3 rodadas): SEGURO

- Rodada 1: espaçamento mínimo de taliscas gerando arames demais (alta), perda silenciosa de vãos, zonas e juntas, fachada obsoleta ao aplicar, camada `__proto__`, mais de 20 camadas por elemento. Corrigidos: contagem antes de alocar e piso de 1 mm no perfil; impacto completo na confirmação; aplicação sobre a fachada atual com reconferência; `Map` para as camadas; aviso e não guardar o mapeamento acima de 20.
- Rodada 2 e 3: fachada obsoleta no impacto. Corrigido. Fechou SEGURO.

### Arquiteto

- 9 achados. Feitos: A1 (token de cor no esboço), A2/A3 (mapeamento no `core`, com `Map` e mescla), A5 (`LayoutOk`), parte de A8 e do A4 (cartão de arquivo extraído). Ficam para a próxima faxina: A4 (helper de confirmação), A6, A7, A9.

### Eren (1 rodada): RESISTIU, cobertura parcial

- Não chegou a "Aplicar à fachada", à proposta de arames nem às travas; exportações não testadas.

## Fase 5 — Áreas de decisão e quantitativo de tela (ADR 0008)

- **BOSS:** não rodou. O script de evidências recusa rodar sob a trava do ciclo da Fase 4 (saída 3); só o usuário libera. A tela foi conferida à mão no navegador de visualização (regiões automáticas, aceitar, desenhar por cliques, concluir, quantitativo de tela). Ajustes feitos nessa conferência: lista de regiões automáticas por tipo e tamanho, com faixa x/y para distinguir iguais; o desenho mostra só as 40 primeiras; texto explicando que a área da lista é a do polígono (com vãos) e o quantitativo os desconta.
- **Defender (2 rodadas): SEGURO.** Rodada 1: ids de áreas repetidos (baixa); o esquema já os rejeitava e ganhou teste. Rodada 2: sanado.
- **Arquiteto (7 itens), para a faxina:** A1 unidades e arredondamento centralizados no core; A2 nome padrão da área fora do core; A3 peças SVG e tipo `Point` compartilhados com `FacadeSketch` (prioridade); A4 `moveVertex`/`removeVertex` no core; A5 dividir `AreasPage`; A6 `meshQuantity` sem array intermediário; A7 mapeamento KIND→tipo junto de `KIND`.
- **Eren (1 rodada): RESISTIU.** Polígono em gravata recusado ("A forma não tem área."). Não cobriu arquivos nem exportações.

## Fase 6 — Cenários, plano de acabamento e comparação (ADR 0009)

- **BOSS:** não rodou (trava do ciclo da Fase 4 segue ativa; só o usuário libera). Tela conferida à mão no navegador de visualização (criar cenário, lacunas por fachada, comparação com mapa e diferença de quantitativos, aviso de perfil incompleto na sugestão). Cenários novos já estão no script de evidências (`cenarios-cenarios.mjs`) para o dia em que a trava for liberada.
- **Defender (2 rodadas): SEGURO.** Rodada 1: passo mínimo e tolerância de prumo gerando candidatos demais (média; piso de 0,1 mm no passo, teto de candidatos incluindo a tolerância), orçamento de trabalho só por fachada (baixa; orçamento acumulado entre fachadas e índice de células por pavimento) e `deltasPavimento` repetido (baixa; rejeitado no esquema).
- **Arquiteto (4 itens), para a faxina:** A1 (prioridade) módulo SVG de elevação compartilhado por `GapMap`, `AreaEditor` e `FacadeSketch`; A2 `suggestPlane` com contexto de pontuação; A3 `scenarioFacade` por entrada e nome das áreas no core; A4 separar contornos automáticos e mover `AREA_STYLE`.
- **Eren (1 rodada): RESISTIU.** Nome de cenário com HTML e fórmula exibido como texto; Δ absurdo recusado. Não testou o otimizador com perfil extremo válido nem exportações. O cenário de teste do Eren (nome com payload) está no projeto de exemplo do navegador de desenvolvimento, sem relevância para o repositório.

## Fase 7: formulário de campo e importação por foto (ADR 0010)

- BOSS: não rodou (trava do ciclo da Fase 4, ver PENDENCIAS.md). Tela verificada à mão no navegador com foto sintética: marcadores achados, recortes corretos, posições gravadas conferidas no armazenamento.
- Defender: rodada 1 (2 médias, 1 baixa: impressão digital do layout, bomba de descompressão, ruído sem teto) corrigida; rodada 2 SEGURO.
- Eren: rodada 1 RESISTIU. Não alcançou a conferência (foto sem marcadores); cobertura da conferência só pela verificação manual e pelo Defender.
- Arquiteto: A1 (ruído de ponto flutuante em arame movido) e A5(a, c) (tinta fraca, tipo do status) corrigidos. Faxina pendente: A2 (total de folhas e QR sem validar tamanho), A3 (chave de campo e payload do QR num só lugar, ids com ":"), A4 (regra "esta foto é desta folha" como função pura testável; memoizar layout), A6 (exports sem uso no index), A7 (jpeg com APP grande, filtro duplicado), A8 (índices por fachada).

## Fase 8: relatório e exportações (ADR 0011)

- BOSS: não rodou (trava do ciclo da Fase 4). PDF, CSV, XLSX e DXF gerados no navegador e conferidos; o PDF foi aberto e os mapas (cor e hachura) e o resumo estão legíveis.
- Defender: rodada 1 SEGURO. Eren: rodada 1 RESISTIU (não exercitou XLSX/PDF abertos nem lógica de negócio; o Eren deixou o projeto de exemplo do navegador de teste com nomes de fórmula, sem relevância para o repositório).
- Arquiteto: A1 (pontos por id de fachada), A9 (camada por protótipo), A6 (nota de truncamento) corrigidos. Faxina pendente: A2, A3 (orquestração fora da tela), A4 (formatador pt-BR único), A5 (constantes de layout, legenda única), A7, A8 (larguras reais Helvetica), A10.

## Fase 9 e taliscas (ADR 0012 e 0013)

- BOSS: não rodou (trava do ciclo da Fase 4). Verificação à mão: build servido em `vite preview`, service worker ativo com 6 arquivos no cache, e o app abriu com o servidor parado.
- Defender: rodada 1 (CSP só nos cabeçalhos: baixa) corrigida com meta CSP no build; rodada 2 SEGURO. Eren: rodada 1 RESISTIU (não conseguiu desligar a rede; o teste offline foi feito à mão).
- Arquiteto: A1 (teste de pureza do core em arquivo próprio, mais estrito), A5, A6 (taliscas como estimativa) corrigidos. Faxina pendente: A2 (lista de `public/`, `base`, `.map`), A3 (separar CSP do precache), A4 (`registerOffline` testável).

## BOSS Fases 4 a 9 (tarefa nova liberada pelo usuário)

- Rodada 1 (REPROVADO): 4 médias (rótulos espremidos no celular, arames só por fachada, ícone de classe ambíguo no cabeçalho, textos provisórios no Perfil) e 2 minor. Corrigidos: rótulos e valores de Materiais, arames no total do projeto, ícone acima do rótulo, "Opcional." no lugar de "Vazio: a definir.", sem "ADR 0008" na tela, taliscas com unidade.
- Rodada 2 (APROVADO, com 2 médias e 2 minor registradas): corrigido o texto "defina a largura/comprimento do rolo" nas linhas de valor. **Divergência para o usuário:** (1) nomes de classe entre Áreas ("Cheia", "Tela", tipos de área desenhada) e Quantitativos ("Camada única", "Camadas com tela de reforço") descrevem conceitos distintos (tipo de área marcada versus classe de espessura), mantidos como estão; (2) "Plano de projeto" e "Levantamento" idênticos na comparação é o caso do projeto sintético sem Δ nem áreas, não defeito de cálculo; (3) contraste do botão desabilitado no tema escuro segue o kit.
