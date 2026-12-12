# Fassad

Ferramenta aberta, local-first (web em localhost), para mapear a geometria do substrato de fachadas e dimensionar o revestimento argamassado: espessura em cada ponto, áreas de corte, áreas de camadas com tela de reforço, cenários e quantitativos. Detalhes de escopo e roadmap no [README.md](README.md).

**Antes de qualquer tarefa, leia o [docs/PROMPT-APP.md](docs/PROMPT-APP.md) (escopo completo e fases, fonte da verdade), o [README.md](README.md) e os ADRs em `docs/adr/`.** Eles contêm as decisões aprovadas. Não reabra decisões já tomadas; se uma decisão mudar, registre um novo ADR.

Este repositório é **público** e recebe colaboradores. O desenvolvimento segue o mesmo processo do Staterly e do Cronian (agentes, ciclo executor × BOSS, revisão de segurança), descrito em [ADR 0001](docs/adr/0001-processo-de-desenvolvimento.md).

## Regras do projeto

- **Nenhum dado de projeto real, nunca.** Projetos de fachada (DWG, DXF, PDF, planilhas de obra), levantamentos de campo, nomes de cliente, obra, endereço ou projetista são protegidos por propriedade intelectual e **não entram no repositório**: nem em código, testes, exemplos, comentários, commits ou documentação. Testes e exemplos usam dados sintéticos criados para o projeto, em `samples/`. Não anonimize um projeto real: gere um fictício. Ver README, seção Segurança.
- Segredos só em `.env` (nunca no repositório); manter `.env.example` atualizado.
- Medidas em **milímetros**; conversões para cm e m só na borda (importação, exportação, exibição). Áreas em m², volumes em m³. Textos de tela em português do Brasil, vírgula decimal e unidade explícita (`12,5 mm`).
- **Parâmetros normativos e de projeto** (espessura mínima e máxima, limite para tela, distância entre taliscas, valor de partida dos arames, sobreposição de tela, etc.) vêm sempre do perfil de parâmetros, nunca fixos no código. Os valores do README são exemplos.
- **Não invente dado técnico** (limites de norma, consumos, produtividades): valores de exemplo são rotulados como exemplo; o que for normativo cita a norma e o item.
- `packages/core` é TypeScript puro: sem DOM, sem arquivo, sem rede. Leitura de DXF, planilha, imagem e exportações ficam em adaptadores; código específico de plataforma (arquivos, câmera, armazenamento) só na camada de adaptadores, para o app Android futuro reaproveitar o `core`.
- Toda regra de cálculo (espessura, classificação, plano de acabamento, quantitativo de tela) precisa de teste automatizado, incluindo os limites exatos.
- Todo arquivo importado (DXF, XLSX, CSV, imagem) é entrada não confiável: validar esquema, tamanho e tipo; nunca interpretar texto do arquivo como HTML; neutralizar fórmulas (`=`, `+`, `-`, `@`) nas exportações CSV e XLSX.
- Nunca registrar dados de projeto em logs, console, mensagens de erro, nomes de arquivo exportados nem metadados (autor, empresa, caminho, EXIF).
- **Comunicação visual:** antes de criar ou alterar qualquer tela ou componente, leia [docs/design.md](docs/design.md) e siga-o. Em resumo: nenhuma cor escrita à mão (só os tokens do tema: `bg-canvas`, `bg-surface`, `bg-raised`, `border-line`, `text-accent`, `text-on-accent`, `text-positive`/`negative`/`attention` e a escala `slate-*`); use os componentes de `apps/web/src/ui/kit.tsx` e as peças `ui-*` de `styles.css`; controles sempre com `h-control`/`min-h-control`; tamanhos de fonte só os da escala do guia; pesquisa sempre como primeiro item da barra de filtros; cor nunca é a única informação (legenda, rótulo ou hachura). Toda tela precisa funcionar no claro e no escuro; cor nova ou tema novo passa em `ui/theme.test.ts`.

## Modelos por tipo de trabalho

Constante no repositório (`.claude/settings.json` e `.claude/agents/`), igual ao Staterly:

- **Pensamento e planejamento** (analisar, investigar, desenhar, decidir, planejar, escrever ADRs): **Sonnet, esforço médio**. Sessão principal e agente `planejador`.
- **Execução** (aplicar plano decidido, editar, renomear, rodar lint/testes/evidências, commit): **Haiku, esforço médio ou baixo**. Agentes `executor` e `mecanico`. Para codificar algo já desenhado, com cálculo especificado: `implementador` (Sonnet, esforço médio).
- Ao delegar com a ferramenta de agentes, escolha o agente pelo tipo de trabalho; não eleve o modelo sem o usuário pedir.
- **Assinatura dos commits:** sempre `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, independentemente do modelo que executa.

Regras: não delegar decisão de cálculo ou de design; conferir o `git diff` antes de aceitar trabalho delegado. Mudança pequena (1–2 edições) faz-se direto, sem subagente.

## Ciclo executor × BOSS (testador cego)

Para toda tarefa com **mudança visível ao usuário** (telas, textos, mapas, números exibidos, relatórios) ou funcionalidade nova, o trabalho só está "pronto" depois deste ciclo. Refatorações internas, docs e mudanças sem efeito na tela ficam só com `pnpm lint && pnpm typecheck && pnpm test`.

> **Estado atual:** o esqueleto do app já existe (`pnpm dev`, `pnpm test`, `pnpm typecheck`, `pnpm lint`). O script `scripts/gerar-evidencias.mjs` (`pnpm evidencias`) gera `evidencias/` com capturas e textos: cenários vazio, cheio e erro, desktop e celular, claro e escuro, relógio fixo e dados sintéticos. Tela nova entra em `ROUTES`; estado novo vira cenário. O script sobe o próprio servidor (porta 5199), mesmo com um `pnpm dev` aberto.

Papéis: **você (executor)** implementa seguindo este arquivo; o **BOSS** (`.claude/agents/BOSS.md`) é o testador independente, só com ferramentas de leitura, que enxerga apenas `evidencias/`.

Prioridades quando houver conflito: **correção dos números (espessuras, áreas, quantitativos) > clareza e usabilidade > estética > tamanho do código**.

**O BOSS roda só no fim de um bloco maior de trabalho**, nunca a cada ajuste: um bloco é um conjunto de mudanças relacionadas, já com lint, tipos, testes e build verdes.

| Etapa                                                                                                                                      | Quem                           | Modelo                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------------------------------ |
| 0. Coleta e gates objetivos                                                                                                                | `scripts/gerar-evidencias.mjs` | nenhum (script)                                                    |
| 1. Pré-triagem objetiva (medidas, datas, acentos, `undefined`/`NaN`, chaves de tradução, idioma, rótulos vazios) → `evidencias/triagem.md` | agente `triagem`               | haiku, esforço baixo                                               |
| 2. Juízes (layout, contraste, texto cortado, coerência dos números, estados vazio/erro/cheio)                                              | agente `BOSS`                  | sonnet, esforço baixo                                              |
| 3. Consolidação e registro (sem reescrever o texto dos juízes)                                                                             | executor                       | haiku                                                              |
| 4. Correção por severidade                                                                                                                 | executor                       | haiku; decisão de cálculo ou design fica com o planejador (sonnet) |

```
repita (até a trava; ver "Travas"):
  1. implemente/corrija
  2. rode `node scripts/gerar-evidencias.mjs --item="<nome neutro do item>" --palavras="<termos que aparecem na tela>"`
     - se algum gate objetivo falhar, volte ao passo 1 SEM chamar o BOSS
  3. (só no fim do bloco) invoque `triagem` e depois `BOSS`, cada um com EXATAMENTE duas linhas: "Rodada N" e "Item alterado: <nome neutro>"
  4. registre os achados: `node scripts/boss-registrar.mjs --criticas=N --altas=N --medias=N --minor=N --ids="a,b"`
     e anote cada rodada em DEFEITOS.md
  5. se o BOSS responder APROVADO (nenhum defeito acima de `minor`): pare e entregue
  6. senão, corrija os defeitos por severidade (critica > alta > media) e volte ao passo 1
```

Regras do ciclo:

- **Quem executa não justifica nada ao BOSS nem à triagem.** O prompt de chamada tem só o número da rodada e o nome neutro do item (ex.: "Mapa de espessura da fachada"), mais a linha de recorte quando houver. Eles não leem `DEFEITOS.md`.
- **O BOSS testa tudo que se relaciona com o item alterado, em qualquer tela** (`evidencias/relacionados.md`).
- **Discordou de um achado?** Não argumente com o BOSS: corrija, ou leve a divergência ao usuário no resumo final.
- **Mesmas evidências a cada rodada:** dados sintéticos com semente fixa e relógio fixo; não mude cenários no meio do ciclo (só acrescente).
- **Tela ou rota nova entra no script** (`ROUTES`); estado novo relevante (erro, vazio, arquivo inválido) vira cenário novo.
- Defeito que o teste automático poderia pegar vira teste (o BOSS é caro e subjetivo).
- **Os dados reais nunca entram nas evidências:** o script usa só dados sintéticos de `samples/`.

### Travas (o ciclo nunca é infinito)

Guardadas em `boss.config.json`. O script recusa a rodada seguinte (código de saída 3) quando **qualquer** uma disparar:

1. **Rodadas máximas por porte da tarefa:** `--porte=pequeno` (3), `medio` (5, o padrão) ou `grande` (8), escolhido na 1ª rodada.
2. **Sem progresso:** 2 rodadas seguidas sem reduzir o total de defeitos `critica + alta + media`, ou sem reduzir `critica + alta` (enquanto existirem).
3. **Defeito repetido:** o mesmo defeito em 2 rodadas (assinaturas curtas com `boss-registrar.mjs --ids="…"`).
4. **Teto de tempo:** 90 minutos desde a 1ª rodada da tarefa.

Quando uma trava dispara, **pare**: informe ao usuário o que sobrou e qual trava disparou, sem esconder nada. **Só o usuário libera** mais rodadas ou inicia uma nova tarefa (`--nova-tarefa --liberado-pelo-usuario`; o histórico anterior é preservado). Nunca edite `boss.config.json` nem o estado para contornar a trava.

## Qualidade de código

Decisão em [ADR 0001](docs/adr/0001-processo-de-desenvolvimento.md).

- **Limites de produção** (ESLint): 500 linhas por arquivo, 100 por função, complexidade 20. Testes e arquivos de dados ficam isentos. A baseline de exceções só encolhe; nunca use `--suppress-all` para acomodar violação nova.
- **Duplicação e código sem uso:** `pnpm lint` roda `jscpd` e `knip`. Exceções vão no `knip.json`, com motivo.
- **Pisos de cobertura por pacote** em `vitest.config.ts`: não baixe um piso para passar; se a cobertura cair, escreva o teste.
- **Antes de criar** componente, hook ou função, o planejador responde por escrito "já existe algo parecido para reaproveitar?" e cita o que achou.
- **Funcionalidade grande** começa com plano curto. **Arquivo acima do limite** é dividido antes de receber mais código.
- **Faxina:** ao fechar cada bloco, rode uma rodada só de refatoração sem mudar comportamento, com `pnpm lint && pnpm typecheck && pnpm test` como rede de segurança. Refatoração vai em commit separado do de funcionalidade. Sem mudança visível, não chame o BOSS. Revise com `/simplify` e `/code-review`.
- **Agente `arquiteto`** (`.claude/agents/arquiteto.md`, revisor cego, só leitura): chame-o ao fechar cada bloco, antes da faxina. Passe só `Escopo: <pasta ou arquivos>` e, se quiser, `Foco: <opcional>`. Ele devolve JSON ordenado por impacto e uma linha final `PRIORIDADE: <id>`. Não escreve código.
- **Agente `Defender`** (`.claude/agents/Defender.md`, revisor de segurança, só leitura, Sonnet esforço baixo): usa **todos os 16 grupos de ataque** em toda rodada e analisa o código atual e as propostas novas. Chame-o ao fechar cada bloco, antes da faxina, e antes de implementar funcionalidade que mexa em arquivos importados, rede, terceiros ou dados de projeto. Passe `Rodada N`, `Bloco: <escopo ou proposta>` e, da 2ª rodada em diante, `Pendentes: <ids>`. Corrija **todos** os achados (critica > alta > media > baixa) e repita em até **5 rodadas**; só `VEREDITO: SEGURO` fecha. Se restar algo na 5ª, ele responde `ESCALAR AO USUARIO` e só o usuário libera mais rodadas, ignora (risco aceito, registrado em `DEFEITOS.md`) ou arbitra.
- **Agente `Eren`** (`.claude/agents/Eren.md`, atacante cego, sem acesso ao código, só navegador): simula ataques ao app em execução e devolve relatório com passos de reprodução. Rode-o **em lote**, ao fechar um conjunto de alterações com tudo verde, depois do Defender. Passe só `Rodada N`, `Alvo: <URL>`, `Lote: <nome neutro>` e, da 2ª rodada em diante, `Pendentes: <ids>`. Corrija **todos** os achados e repita em até **5 rodadas**; se restar algo na 5ª, ele responde `ESCALAR AO USUARIO` e **só o usuário arbitra**. Nunca aponte dados reais como alvo.

## Convenções

- Responder ao usuário em PT-BR.
- **Commit:** ao final de toda solicitação concluída, faça `git commit` com mensagem descritiva (autorização do projeto), salvo quando o usuário disser para não fazer. Rode antes a verificação cabível. Antes de commitar, confira `git status` e `git diff --cached --stat`: só código, documentação e dados sintéticos de `samples/`; nunca segredo nem arquivo de projeto.
- **Push:** o repositório é público, então **o push só acontece quando o usuário pedir** (diferente do Staterly, que tem autorização permanente). Um arquivo protegido enviado por engano fica no histórico mesmo se apagado depois.
- Sem backend e sem serviços externos de OCR ou IA que recebam dados de projeto; sem implementação mobile por ora.
- Gerenciador de pacotes: pnpm. Verificação: `pnpm lint && pnpm typecheck && pnpm test` (quando houver `package.json`).
