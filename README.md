# Fassad

Ferramenta aberta para **mapear a geometria do substrato de fachadas** (prumo e planicidade da base) e, a partir disso, **dimensionar o revestimento argamassado**: espessura em cada ponto, áreas de corte, áreas de enchimento em várias camadas, áreas com tela metálica de reforço e quantitativos.

> **Status:** em fase de concepção. Este README descreve o escopo e a arquitetura-alvo. O que ainda não existe está marcado em [Roadmap](#roadmap).

---

## Problema

Antes de revestir uma fachada, é preciso saber o quanto a base (alvenaria e estrutura de concreto) está fora do prumo e fora de plano. Isso define:

- onde há **ressalto** (espessura insuficiente: corte ou desbaste);
- onde há **reentrância** (espessura excessiva: enchimento em camadas e, quando necessário, **tela de reforço**);
- quanto material será consumido.

Hoje isso costuma ser feito com fio de prumo, arames-guia e trena, anotado em papel ou planilha e conferido de forma manual. O Fassad digitaliza esse fluxo e o torna comparável: o que foi **decidido** contra o que foi **medido**.

## Conceito

```
 arame de prumo (a uma distância de referência da face de projeto)
        │
        │◄── m (medida em campo: arame → base)
        ▼
  ░░░░ base (alvenaria / concreto)
  ▓▓▓▓ revestimento de espessura  t = m − d₀
        │
  ──────┴── plano de acabamento (face de projeto)
```

- **d₀** é o valor de partida informado pelo usuário (por exemplo, o afastamento marcado na base da torre e transportado para cima para posicionar os arames).
- **m** é a distância medida entre o arame e a base, em pontos de alvenaria e de estrutura, por pavimento.
- **t** é a espessura resultante, classificada segundo parâmetros configuráveis.

> A convenção `t = m − d₀` é a adotada no projeto inicial e deve ser validada em campo antes de ser considerada definitiva.

## Funcionalidades

### 1. Parâmetros configuráveis

Todos os limites ficam em um perfil de parâmetros editável e versionável, nunca fixos no código. Valores iniciais sugeridos (**exemplo; confirme com o projetista e com as normas aplicáveis**):

| Parâmetro                               | Exemplo                                                   |
| --------------------------------------- | --------------------------------------------------------- |
| Espessura mínima de uma camada          | 20 mm                                                     |
| Espessura máxima de uma camada          | 50 mm                                                     |
| Espessura total admissível              | 20 a 80 mm                                                |
| Acima do limite total                   | fora de norma, requer consulta ao projetista              |
| Tela obrigatória                        | espessura acima de 50 mm, mais zonas indicadas em projeto |
| Espessura da última camada sobre a tela | cerca de 30 mm                                            |
| Distância máxima entre taliscas         | 2 m, na horizontal e na vertical                          |
| Juntas horizontais                      | a cada pavimento, espaçamento máximo de 3 m               |
| Juntas verticais                        | espaçamento máximo de 6 m                                 |
| Tela eletrosoldada                      | fio e malha configuráveis                                 |

Regras de classificação por ponto:

| Espessura `t`                             | Ação                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `t` abaixo do mínimo                      | **Corte** ou desbaste da base, ou revisão do plano de acabamento         |
| mínimo ≤ `t` ≤ máximo de uma camada       | **Camada única**, sem tela, salvo zona de projeto                        |
| máximo de uma camada < `t` ≤ máximo total | **Duas camadas** (primeira cheia + camada final) **com tela de reforço** |
| `t` acima do máximo total                 | **Fora do admissível**, exige decisão do projetista                      |

### 2. Levantamento em campo

O levantamento é a **superfície de controle**. Há três formas de entrada, todas convergindo para o mesmo modelo de dados:

1. **Formulário emitido pelo app** (PDF para impressão), preenchido à mão e **importado por foto**, com reconhecimento automático. O formulário tem marcadores de alinhamento e campos em caixas, para ler os dígitos de forma confiável.
2. **Planilha-modelo emitida pelo app** (XLSX/CSV), preenchida e importada.
3. **Digitação direta** na interface.

Cada ponto registra: fachada, pavimento, arame, tipo de base (alvenaria ou concreto) e a medida `m`.

### 3. Projeto de fachada (DXF)

- Leitura de **DXF** com a geometria da fachada (contornos, esquadrias, pavimentos, zonas).
- O app **propõe a disposição dos arames de prumo** (e das taliscas, respeitando o limite de distância) e aceita **customização**: mover, adicionar e remover arames.
- Mapeamento de _layers_ do DXF para elementos do modelo (configurável).
- **DWG** não é lido diretamente (formato proprietário). Converta antes para DXF; veja [Limitações conhecidas](#limitações-conhecidas).

### 4. Cenários

Um **cenário** é um conjunto de decisões tomadas por um usuário sobre a fachada: plano de acabamento, áreas de corte, áreas de enchimento em camadas e áreas com tela. O app permite:

- criar vários cenários a partir do mesmo levantamento;
- **compará-los entre si** e **contra a superfície de controle** (o levantamento);
- apontar divergências: pontos com espessura fora do admissível, decisões que não cobrem uma região crítica, tela faltando ou sobrando.

### 5. Desenho de áreas e quantitativos

- Desenho de polígonos de **corte**, **cheia em camadas** e **tela de reforço** sobre a fachada.
- Quantitativos por fachada, pavimento e cenário: área de tela (com sobreposição configurável), área e volume estimado de argamassa por camada, área de corte e número de arames e taliscas.
- Mapa de calor de espessura e exportação (PDF, CSV e DXF das áreas desenhadas).

## Arquitetura

Monorepo em **TypeScript**, com o núcleo de cálculo independente de interface, de modo que possa ser reutilizado em um app Android no futuro.

```
Fassad/
├─ packages/
│  └─ core/        # Lógica pura, sem DOM: espessura, classificação (e, a seguir, cenários
│                  # e quantitativos). Testada isoladamente.
├─ apps/
│  └─ web/         # Interface web (React + Vite, Tailwind)
│     └─ src/
│        ├─ styles.css     # tokens visuais (mesmos do Staterly)
│        └─ ui/theme.ts    # motor de temas, com testes de contraste
├─ samples/        # (a criar) SOMENTE dados sintéticos
├─ scripts/        # ciclo de testes (evidências e registro do BOSS)
├─ docs/
│  ├─ design.md    # guia de comunicação visual
│  └─ adr/         # decisões de arquitetura e de processo
├─ .claude/agents/ # agentes de desenvolvimento
└─ CLAUDE.md       # regras de trabalho para colaboradores e agentes
```

Princípios:

- `core` não depende de navegador, arquivos nem rede.
- Importação e exportação (DXF, XLSX, PDF, OCR) ficam em adaptadores separados.
- Tudo roda **localmente no navegador**; nenhum dado de projeto é enviado a servidores.

## Identidade visual

O Fassad usa **os mesmos parâmetros visuais do Staterly**: tokens de cor (`canvas`, `surface`, `raised`, `line`, `accent`, `positive`, `negative`, `attention`, escala `slate-*`), raios sóbrios, altura única de controle, fonte do sistema, 18 esquemas de cores (padrão **Oceano**) e modos claro, escuro e automático. As cores de qualquer tema saem só da paleta dele, com contraste mínimo garantido por teste.

- Guia obrigatório: [`docs/design.md`](docs/design.md).
- Tokens: [`apps/web/src/styles.css`](apps/web/src/styles.css). Temas: [`apps/web/src/ui/theme.ts`](apps/web/src/ui/theme.ts).
- Regra extra do Fassad: **cor nunca é a única informação**. O mapa de espessura e as classes (corte, camada única, camadas com tela) também têm legenda e rótulo, para daltonismo e impressão em preto e branco.

## Processo de desenvolvimento

O projeto segue o mesmo processo do Staterly e do Cronian, descrito em [`CLAUDE.md`](CLAUDE.md) e no [ADR 0001](docs/adr/0001-processo-de-desenvolvimento.md):

| Agente                 | Papel                                                                       |
| ---------------------- | --------------------------------------------------------------------------- |
| `planejador`           | Decide o desenho e escreve o plano antes de qualquer código (Sonnet)        |
| `executor`, `mecanico` | Aplicam o plano, rodam gates, fazem commit (Haiku)                          |
| `implementador`        | Codifica o que já está especificado, com testes (Sonnet)                    |
| `triagem` e `BOSS`     | Testadores cegos: veem só as evidências (capturas e textos), nunca o código |
| `arquiteto`            | Revisor de código cego: duplicação, tamanho, acoplamento                    |
| `Defender`             | Revisor de segurança do código e das propostas (16 grupos de ataque)        |
| `Eren`                 | Atacante cego: tenta quebrar o app em execução                              |

Ciclo de entrega: implementar, gerar evidências, triagem e BOSS no fim de cada bloco de trabalho, com travas de rodadas e de tempo (`boss.config.json`). Limites de qualidade: 500 linhas por arquivo, 100 por função, complexidade 20.

> Quem contribui sem usar os agentes segue as mesmas regras: leia o `CLAUDE.md`, o `docs/design.md` e rode `pnpm lint && pnpm typecheck && pnpm test` antes de abrir o _pull request_.

## Como rodar (localhost)

Pré-requisitos: Node.js 24 ou superior e pnpm.

```powershell
git clone https://github.com/mcloir/Fassad.git
cd Fassad
pnpm install
pnpm dev
```

Abra **http://localhost:5173**. A porta é fixa (`strictPort`): se estiver ocupada, o comando falha em vez de trocar de porta.

Outros comandos: `pnpm test`, `pnpm typecheck`, `pnpm lint` e `pnpm build`.

> **Estado atual (Fase 1):** projetos salvos no navegador (IndexedDB), com exportação e importação do arquivo `.fassad.json` (validado e conferido antes de gravar); cadastro de fachadas e pavimentos; perfil de parâmetros editável, exportável e importável; projeto de exemplo com dados sintéticos; calculadora de espessura em um ponto; esquema de cores e modo claro/escuro. O restante do roadmap ainda não existe.

## Segurança e propriedade intelectual

**Este é um repositório público. Nunca faça commit de:**

- projetos de clientes: DWG, DXF, PDF, imagens de pranchas, memoriais e planilhas de obra;
- nome de cliente, obra, endereço, empresa projetista ou qualquer dado que os identifique;
- levantamentos reais de campo;
- chaves de API, tokens, senhas, arquivos `.env` e certificados.

Como o projeto se protege:

- O [`.gitignore`](.gitignore) bloqueia por padrão extensões de projeto (`*.dwg`, `*.dxf`, `*.pdf`, `*.xlsx`…), as pastas `private/`, `data/` e `local/`, e arquivos de ambiente. As exceções são feitas explicitamente em `samples/`.
- `samples/` contém **apenas dados sintéticos**, criados para o projeto. Se precisar de um exemplo, gere um fictício; não anonimize um projeto real.
- O app não tem backend: sem credenciais no código e sem envio de dados.
- Recomenda-se rodar um verificador de segredos antes de cada push, por exemplo `gitleaks`.
- Parâmetros normativos e valores de exemplo neste README são genéricos e configuráveis, **sem relação com qualquer projeto específico**.

Se um arquivo protegido for commitado por engano, **avise o mantenedor imediatamente**: remover o arquivo em um commit novo não o apaga do histórico.

## Limitações conhecidas

- **DWG:** não há leitor DWG aberto e confiável em TypeScript. O fluxo previsto é converter para DXF com uma ferramenta externa (por exemplo, ODA File Converter ou LibreDWG) antes de importar.
- **Reconhecimento de formulário por foto:** a precisão depende da iluminação, do enquadramento e da caligrafia. O app mostra os valores lidos para **conferência humana** antes de aceitá-los.
- **Normas:** o app aplica os parâmetros configurados; **não substitui o projetista de revestimento** nem a leitura da norma. Os valores de exemplo devem ser conferidos antes do uso.

## Roadmap

O escopo completo, com regras de cálculo, fases e critérios de aceite, está em [`docs/PROMPT-APP.md`](docs/PROMPT-APP.md).

- [x] Esqueleto do app (pnpm, Vite, React, Tailwind, tema) e `core` com espessura e classificação de um ponto
- [x] `core`: modelo de dados, perfil de parâmetros, arquivo de projeto `.fassad.json` e dados sintéticos; telas de projetos, fachadas, pavimentos e perfil, salvas no navegador (Fase 1)
- [x] Planilha-modelo (emissão e importação) e digitação em grade (Fase 2)
- [x] Superfície de controle, mapa de espessura e de classes por fachada, inspeção de ponto e quantitativos básicos (Fase 3)
- [x] Leitura de DXF (ASCII, 2D), mapeamento de _layers_ e proposta de arames (Fase 4)
- [x] Taliscas (quantidade pela regra de distância máxima; premissa no ADR 0013)
- [x] Desenho de áreas (corte, cheia, tela), regiões automáticas e quantitativo de tela (Fase 5)
- [x] Cenários, plano de acabamento deslocado, sugestão de plano ótimo e comparação com a superfície de controle (Fase 6)
- [x] Formulário PDF e importação por foto, com distância entre arames (conferência obrigatória; sem reconhecimento automático de manuscrito, ADR 0010)
- [x] Exportação (relatório PDF, CSV, XLSX, DXF; ADR 0011)
- [ ] App Android (futuro; o `core` já é testado como livre de plataforma, ADR 0012)

## Contribuindo

Contribuições são bem-vindas. Antes de abrir um _pull request_:

0. Leia o [`CLAUDE.md`](CLAUDE.md) e o [`docs/design.md`](docs/design.md).
1. Confira que **nenhum arquivo de projeto real ou dado identificável** foi incluído.
2. Mantenha a lógica de cálculo em `packages/core`, com testes.
3. Descreva a regra normativa ou de projeto em que a mudança se baseia.

## Licença

A definir pelo mantenedor antes da primeira contribuição externa. Até lá, todos os direitos reservados.
