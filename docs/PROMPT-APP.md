# Fassad — Prompt de elaboração completa do app

> **Fonte da verdade do escopo.** Este documento é o pedido completo do dono do produto, consolidado.
> Quem desenvolve (pessoa ou agente) lê este arquivo, o [`CLAUDE.md`](../CLAUDE.md), o
> [`README.md`](../README.md), o [`docs/design.md`](design.md) e os ADRs em [`docs/adr/`](adr/)
> antes de qualquer tarefa. Mudança de escopo entra aqui e, se for decisão de arquitetura, num ADR.
>
> **Repositório público.** Nenhum dado de projeto real (cliente, obra, endereço, projetista,
> pranchas, levantamentos) pode aparecer neste arquivo, no código, nos testes ou nos exemplos.
> Os valores numéricos abaixo são **exemplos** de um projeto típico de revestimento de fachada e
> ficam todos no perfil de parâmetros, editáveis.

---

## 1. Papel

Você é o time de desenvolvimento do **Fassad**. A sessão principal pensa (entende, decide, especifica e
revisa) e delega o trabalho mecânico aos agentes de `.claude/agents/`, conforme o `CLAUDE.md`. Cada fase
abaixo é um **bloco de trabalho**: começa com plano do `planejador`, termina com gates verdes, ciclo
`triagem` + `BOSS` (se houver mudança visível), `arquiteto`, `Defender`, faxina e commit. O `Eren` roda
ao fim das fases que abrem superfície nova de entrada (importação de arquivos, foto, DXF).

Responda e escreva a interface em **português do Brasil**.

## 2. Objetivo do produto

Ferramenta web local (localhost, sem backend) para a **engenharia de produção de fachadas**:

1. **Mapear a geometria do substrato** (alvenaria e estrutura de concreto) a partir de medidas de campo
   tomadas com arames de prumo.
2. **Definir as espessuras do revestimento argamassado** (emboço) em cada ponto e as **formas de ajuste**:
   **corte** (ressaltos), **camada única**, **várias camadas (cheias)** e **tela metálica de reforço**.
3. **Desenhar as áreas** de cada tratamento sobre a fachada e **calcular quantitativos** (tela, argamassa,
   corte, arames, taliscas).
4. **Criar cenários** de decisão e **compará-los com a superfície de controle** (o levantamento).
5. Ler o **projeto da fachada em DXF**, **propor a disposição dos arames** e aceitar customização.
6. Emitir os **documentos de campo** (formulário e planilha-modelo) e **importá-los de volta** (planilha
   ou foto do formulário).

Uso típico: o engenheiro prepara o projeto no escritório, emite o formulário, a equipe mede em campo na
balança (1ª descida, depois do chapisco e da colocação dos arames), os dados voltam ao app, o engenheiro
decide o plano de acabamento e os tratamentos, e emite o mapa e os quantitativos para a execução.

## 3. Domínio e glossário

| Termo                      | Significado no app                                                                                                                                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fachada**                | Um plano vertical do edifício (ex.: Norte, Sul, Leste, Oeste, fachadas internas). Tem largura, pavimentos e vãos.                                                                                                                         |
| **Pavimento**              | Faixa horizontal da fachada, com cota de piso e altura. Juntas horizontais coincidem com a interface estrutura/alvenaria de cada pavimento.                                                                                               |
| **Base / substrato**       | Alvenaria ou estrutura de concreto (pilar, viga, laje) sobre a qual vai o revestimento. Cada ponto medido registra o tipo de base.                                                                                                        |
| **Arame (prumada)**        | Fio de prumo vertical, fixado no topo e ancorado na base, que serve de referência. Tem posição horizontal na fachada (x).                                                                                                                 |
| **Valor de partida `d₀`**  | Afastamento do arame em relação à face de projeto (plano de acabamento), marcado ("agalgado") na base da torre e transportado para cima para posicionar todos os arames. Exemplo: **150 mm**. O usuário informa; pode variar por fachada. |
| **Medida `m`**             | Distância, medida em campo, do arame até a base, num ponto (arame × pavimento × tipo de base).                                                                                                                                            |
| **Espessura `t`**          | Espessura de revestimento necessária no ponto: **`t = m − d₀`** (convenção a validar em campo; ver §12).                                                                                                                                  |
| **Plano de acabamento**    | Superfície final do revestimento. Por padrão é a face de projeto; um cenário pode deslocá-lo (por fachada ou por pavimento) e isso muda todas as espessuras: `t' = t + Δ`.                                                                |
| **Talisca / mestra**       | Referências de espessura fixadas nos locais dos arames; distância máxima entre taliscas (ex.: **2 m** na horizontal e na vertical).                                                                                                       |
| **Cheia**                  | Camada de enchimento antes da camada final, quando a espessura exige mais de uma camada.                                                                                                                                                  |
| **Tela de reforço**        | Tela metálica eletrosoldada fixada com pino de aço e arruela, imersa na última camada.                                                                                                                                                    |
| **Superfície de controle** | O levantamento de campo interpolado: a "verdade" medida contra a qual os cenários são comparados.                                                                                                                                         |
| **Cenário**                | Conjunto de decisões do usuário (plano de acabamento, áreas de corte, cheias e tela) sobre um levantamento.                                                                                                                               |

## 4. Regras de cálculo (todas parametrizadas)

### 4.1 Espessura e classificação por ponto

- `t = m − d₀` (milímetros). Medidas inválidas (vazio, não numérico, infinito) não viram zero: o ponto
  fica **sem medida** e aparece como lacuna no mapa.
- Classificação (já implementada em `packages/core/src/thickness.ts`; limites inclusivos no teto):

| Espessura `t`                         | Classe                 | Tratamento                                                 |
| ------------------------------------- | ---------------------- | ---------------------------------------------------------- |
| `t < mínimo da camada`                | **Corte**              | Cortar ou desbastar a base, ou rever o plano de acabamento |
| `mínimo ≤ t ≤ máximo da camada`       | **Camada única**       | Sem tela, salvo zona de tela indicada em projeto           |
| `máximo da camada < t ≤ máximo total` | **Camadas com tela**   | Primeira cheia + camada final; tela em todo o trecho       |
| `t > máximo total`                    | **Fora do admissível** | Não previsto em norma: exige decisão do projetista         |

- **Composição das camadas** quando `t` exige duas: a primeira cheia tem espessura tal que a camada final
  fique com cerca de **30 mm** (parâmetro); a tela fica **no meio da última camada**. Cada camada respeita
  o mínimo e o máximo de uma camada; se não for possível, o ponto é sinalizado.
- Exemplos de limites (perfil padrão, **editável**): mínimo da camada **20 mm**, máximo da camada
  **50 mm**, total admissível **20 a 80 mm**, tela obrigatória acima de **50 mm**.

### 4.2 Tela de reforço

Duas origens, somadas sem dupla contagem:

1. **Por espessura:** todo trecho com `t` acima do limite de tela (ex.: 50 mm) recebe tela.
2. **Por projeto:** zonas indicadas no projeto, independentemente da espessura. Tipos típicos (camadas do
   DXF ou desenho manual): faixa horizontal no **fundo de viga**, no **topo de viga**, no **eixo da laje**
   e faixa vertical no **pilar** (interface estrutura/alvenaria). A largura de cada faixa é parâmetro.

Especificação de exemplo: tela eletrosoldada, fio **1,24 mm**, malha **25 × 25 mm**, fixação com pino
de aço e arruela. Parâmetros de quantitativo: largura do rolo ou painel, **transpasse/sobreposição** entre
telas e perda (%). O projeto de exemplo indica "afastamento de 5 cm entre tela": **não está claro se é
transpasse ou espaçamento** — fica como parâmetro com rótulo neutro até o dono confirmar (§12).

### 4.3 Superfície de controle (interpolação)

- Os pontos medidos formam uma grade irregular (arames × pavimentos, com até dois pontos por pavimento:
  alvenaria e estrutura). A superfície de controle é a interpolação dessa grade sobre a fachada.
- Método inicial: **interpolação bilinear** dentro de cada célula arame × pavimento, sem extrapolar além
  dos arames das bordas (fora deles, área "sem dado"). O método fica isolado em `core` para poder ser
  trocado; a escolha é registrada em ADR.
- Resolução da malha de cálculo é parâmetro (ex.: 10 cm), com **teto de número de células** para não
  travar o navegador.

### 4.4 Quantitativos

Por fachada, pavimento e cenário:

- **Área** (m²) de cada classe e da fachada total; a soma das classes **bate** com a área revestível
  (fachada menos vãos).
- **Tela** (m²): área de tela por espessura + por projeto, com transpasse e perda; e a conversão em
  rolos ou painéis.
- **Argamassa** (m³ ou litros): volume por camada (`∫ t dA` sobre a malha), separado em cheia e camada
  final; consumo por m² opcional.
- **Corte** (m² e, se possível, volume a remover).
- **Arames** (quantidade e comprimento total) e **taliscas** (quantidade pela regra de distância máxima).
- Toda regra tem teste com casos de borda (limite exato, célula sem dado, polígono vazio, vão que cobre a
  fachada inteira).

### 4.5 Plano de acabamento ótimo (sugestão, não imposição)

O app sugere o deslocamento `Δ` do plano de acabamento (por fachada; opcionalmente por pavimento, com
tolerância de prumo) que **minimiza** um custo configurável (peso do volume de argamassa, da área de corte
e da área de tela), respeitando: nenhum ponto acima do máximo total, se possível; continuidade com
esquadrias e juntas. O usuário aceita, ajusta ou ignora; a sugestão vira um cenário.

## 5. Perfil de parâmetros

Tudo que é normativo ou de projeto vive num **perfil** versionado, editável na interface, exportável e
importável. Nada disso fica fixo no código. Campos mínimos (valores de exemplo):

| Grupo       | Parâmetro                                                                        | Exemplo                |
| ----------- | -------------------------------------------------------------------------------- | ---------------------- |
| Partida     | Valor de partida `d₀` (por fachada)                                              | 150 mm                 |
| Camadas     | Espessura mínima / máxima de uma camada                                          | 20 / 50 mm             |
| Camadas     | Espessura total máxima                                                           | 80 mm                  |
| Camadas     | Espessura alvo da camada final sobre a tela                                      | 30 mm                  |
| Tela        | Limite de espessura que exige tela                                               | 50 mm                  |
| Tela        | Fio / malha                                                                      | 1,24 mm / 25 × 25 mm   |
| Tela        | Largura do rolo ou painel, transpasse, perda                                     | a definir pelo usuário |
| Tela        | Largura das faixas de projeto (fundo de viga, topo de viga, eixo de laje, pilar) | a definir              |
| Referências | Distância máxima entre taliscas (h / v)                                          | 2 m / 2 m              |
| Juntas      | Horizontal: a cada pavimento, espaçamento máximo                                 | 3 m                    |
| Juntas      | Vertical: espaçamento máximo                                                     | 6 m                    |
| Cálculo     | Resolução da malha / teto de células                                             | 10 cm / a definir      |
| Otimização  | Pesos de volume, corte e tela                                                    | a definir              |

Validação: `0 < mínimo ≤ máximo da camada ≤ máximo total`, unidades explícitas, sem valores negativos
onde não cabem. O perfil mostra o aviso "valores de exemplo: confira a norma e o projeto".

## 6. Funcionalidades por fase

Cada fase termina utilizável e com critérios de aceite verificáveis. **Não pule fases**; dentro de cada
uma, o `planejador` quebra em passos de um commit.

### Fase 0 — Base (feita)

Esqueleto pnpm/Vite/React/Tailwind, `kit.tsx`, tema, `core` com espessura e classificação de um ponto,
agentes e processo, e `scripts/gerar-evidencias.mjs` (rotas do Fassad, dados sintéticos e relógio
fixos, capturas desktop e celular, claro e escuro) para o ciclo do BOSS.

### Fase 1 — Modelo de dados, persistência e dados sintéticos (feita; ADR 0003)

- Tipos e esquemas (Zod) em `core`: **Projeto** → **Fachadas** → **Pavimentos** (cota, altura) →
  **Arames** (posição x) → **Pontos** (arame × pavimento × base: alvenaria | estrutura, medida, data,
  observação) + **Vãos** (retângulos/polígonos) + **Perfil de parâmetros** + **Cenários**.
- Persistência **local**: projeto salvo no navegador (IndexedDB) e em **arquivo de projeto** exportável e
  importável (JSON validado por esquema, com versão de formato). Preferências do usuário (tema, modo)
  gravadas junto do projeto, não em `localStorage`. A forma exata vai em ADR.
- **Gerador de dados sintéticos** (`samples/`): edifício fictício com 4 fachadas, ~12 pavimentos, vãos e
  medidas com ressaltos e reentrâncias plausíveis, semente fixa. É o que testes e evidências usam.
- Telas: lista de projetos, novo projeto, cadastro de fachadas e pavimentos, edição do perfil.
- Aceite: criar, salvar, fechar, reabrir e exportar/importar um projeto sem perda; arquivo inválido é
  recusado com mensagem clara.

### Fase 2 — Levantamento de campo (planilha e digitação)

- **Planilha-modelo emitida pelo app** (XLSX e CSV) a partir do projeto: uma linha por ponto
  (fachada, pavimento, arame, base, medida, observação), com cabeçalho e instruções; colunas de chave
  travadas para a equipe só preencher a medida.
- **Importação** da planilha preenchida: validação de esquema, tamanho e tipos; relatório de linhas
  aceitas, rejeitadas (com motivo) e pontos faltando; nada é gravado sem o usuário confirmar.
- **Digitação direta** numa grade arame × pavimento, com navegação por teclado.
- Aceite: ciclo emitir → preencher → importar com dados sintéticos; exportações neutralizam fórmulas
  (`=`, `+`, `-`, `@`).

### Fase 3 — Superfície de controle, mapa e quantitativos básicos

- Interpolação (§4.3), **mapa de calor de espessura** por fachada (rampa de uma cor do tema, legenda em
  mm), **mapa de classes** (corte, camada única, camadas com tela, fora do admissível) com legenda,
  rótulo e hachura (cor nunca é a única informação).
- Inspeção de ponto: clicar mostra medida, `t`, classe e composição das camadas.
- Quantitativos por classe, fachada e pavimento (§4.4, sem tela de projeto ainda).
- Aceite: soma das áreas por classe = área revestível; números iguais em todas as telas.

### Fase 4 — Projeto em DXF e proposta de arames

- **Importar DXF** (2D, elevação da fachada): contorno, pavimentos (linhas de piso), vãos (esquadrias),
  juntas e zonas de tela de projeto. **Mapeamento de camadas** (layer → elemento) configurável e salvo no
  perfil. **DWG** não é lido: o app orienta a converter para DXF (ODA File Converter ou LibreDWG).
- O DXF é **entrada não confiável**: limites de tamanho e de entidades, coordenadas validadas, texto do
  arquivo nunca interpretado como HTML, metadados descartados.
- Escala e origem: o usuário confirma a unidade do desenho (mm, cm, m) e o ponto de referência (base da
  torre, onde se agalga o valor de partida).
- **Proposta automática de arames**: nas bordas da fachada e dos vãos, junto às juntas verticais, e
  intermediários de modo que a distância entre arames não passe do máximo entre taliscas; evitar cair
  sobre vãos. O usuário **move, adiciona e remove** arames; a proposta pode ser regenerada sem apagar os
  ajustes manuais marcados como travados.
- Aceite: DXF sintético importado, arames propostos respeitando as regras, edição manual persistida.

### Fase 5 — Desenho de áreas e quantitativos de tela

- **Áreas automáticas** a partir da classificação (polígonos simplificados das regiões de corte, cheia e
  tela) e **desenho manual** de polígonos (criar, editar vértices, apagar, travar) sobre a fachada.
- **Zonas de tela de projeto** (do DXF ou desenhadas): faixas de fundo de viga, topo de viga, eixo de laje
  e pilar, com largura do perfil.
- **Quantitativo de tela**: união das áreas (sem dupla contagem) + transpasse + perda, em m² e em rolos
  ou painéis; também argamassa por camada e corte.
- Aceite: o quantitativo de tela do relatório bate com o das áreas desenhadas; mudar um parâmetro
  recalcula tudo.

### Fase 6 — Cenários e comparação com a superfície de controle

- Criar cenário a partir do levantamento ou duplicar outro; cada cenário tem seu **plano de acabamento**
  (`Δ` por fachada ou por pavimento) e suas **áreas de decisão** (corte, cheias, tela).
- **Sugestão de plano ótimo** (§4.5) como cenário.
- **Comparação** lado a lado (cenário × superfície de controle e cenário × cenário): mapa de diferenças,
  pontos onde a decisão não cobre o que o levantamento exige (ex.: `t` acima do limite sem tela, corte
  não marcado), tela ou corte sobrando, e diferença de quantitativos.
- Aceite: um cenário com decisões incompletas aponta exatamente os pontos descobertos; os totais dos dois
  lados batem com as telas de quantitativos.

### Fase 7 — Formulário de campo em PDF e importação por foto

- **Formulário emitido pelo app** (PDF A4, papel branco): uma folha por fachada/trecho, com marcadores
  de alinhamento nos cantos, identificador do projeto e da folha (QR), e **caixas por dígito** para cada
  medida (arame × pavimento × base), além do campo de observação.
- **Importação por foto** (câmera ou arquivo): correção de perspectiva pelos marcadores, leitura do QR,
  reconhecimento dos dígitos **localmente no navegador** (sem serviço externo; bibliotecas sem envio de
  dados), e **tela de conferência obrigatória** mostrando cada valor lido ao lado do recorte da imagem,
  com os de baixa confiança destacados. Nada é gravado sem confirmação.
- **Distância entre arames no formulário** (pedido do usuário): cada folha traz, para cada arame, a
  caixa por dígito da **distância ao arame anterior** (mm), junto do valor previsto pelo projeto. A
  equipe de obra a preenche; no envio, a conferência mostra o valor lido ao lado do recorte e, **só
  depois da confirmação**, o app atualiza as posições dos arames (cada x = soma das distâncias a partir
  do primeiro arame). Arame travado ou com medidas só muda com confirmação explícita; distância
  ilegível ou que deixe o arame fora da largura nunca é aplicada em silêncio.
- Fotos: EXIF descartado; a imagem não é guardada além do necessário.
- Aceite: formulário sintético preenchido e fotografado é lido com conferência; valor ilegível nunca vira
  número silenciosamente.

### Fase 8 — Relatórios e exportação

- **Relatório PDF** por fachada: mapa de classes com legenda, mapa de espessura, tabela de pontos,
  quantitativos, parâmetros usados e cenário escolhido; papel branco, cores fixas e hachuras.
- **Exportação CSV/XLSX** (pontos, quantitativos) e **DXF** das áreas desenhadas e dos arames, em camadas
  nomeadas, para voltar ao CAD.
- Nome de arquivo e metadados sem dado identificável além do que o usuário digitou.

### Fase 9 — Offline e preparação para Android

- PWA (funciona sem rede no canteiro), com cache só dos arquivos do app, nunca de dados de projeto.
- Revisão de que `core` não depende de DOM, para reaproveitar num app Android futuro (fora deste escopo).

## 7. Interface (telas previstas)

Projetos · Projeto (visão geral) · Fachadas e pavimentos · Perfil de parâmetros · Projeto DXF e arames ·
Levantamento (grade, importação, conferência de foto) · Mapa (espessura e classes) · Áreas e desenho ·
Cenários e comparação · Quantitativos · Documentos (formulário, planilha-modelo, relatório) · Aparência ·
Ajuda.

Todas seguem o `docs/design.md`: tokens do tema, `kit.tsx`, `PageHeader`, pesquisa abrindo a `Toolbar`,
um botão primário por tela, claro e escuro, celular sem rolagem horizontal. Desenho da fachada em SVG
(ou canvas, se o desempenho exigir; decisão em ADR), com zoom, pan e cores dos tokens. Estados vazio,
erro e cheio em toda tela. Toda tela nova entra no `gerar-evidencias.mjs`.

## 8. Arquitetura

- **`packages/core`**: TypeScript puro (sem DOM, arquivo nem rede): modelo, esquemas, espessura,
  classificação, composição de camadas, interpolação, áreas, quantitativos, cenários, otimização,
  proposta de arames. Cobertura mínima de 90%.
- **Adaptadores** (em `apps/web` ou pacotes próprios): DXF, XLSX/CSV, PDF, foto/OCR, armazenamento,
  exportações. Cada um com limites de tamanho e validação de esquema.
- **`apps/web`**: React + Vite + Tailwind, estado com Zustand, sem backend, CSP rígida (já em
  `vite.config.ts`), nenhuma requisição para fora.
- Dependências novas: versões fixadas no lockfile, sem `postinstall` desconhecido, avaliadas pelo
  `Defender` antes de entrar.
- Decisões ainda abertas, a registrar em ADR quando chegar a fase: formato do arquivo de projeto e
  IndexedDB; método de interpolação; SVG × canvas; biblioteca de DXF; biblioteca de leitura de dígitos;
  geração de PDF.

## 9. Regras não negociáveis

1. **Nenhum dado de projeto real** no repositório (código, testes, exemplos, docs, commits, evidências).
   Dados de teste são sintéticos e gerados com semente.
2. **Parâmetros nunca fixos no código**; valores de exemplo rotulados como exemplo; nada de dado técnico
   inventado sem rótulo.
3. Medidas em **mm** internamente; m², m³ e conversões só na borda; texto pt-BR com vírgula decimal e
   unidade (`12,5 mm`).
4. Arquivos importados são **não confiáveis**; exportações neutralizam fórmulas; metadados descartados.
5. **Sem backend e sem serviço externo** que receba dados de projeto (OCR e IA só locais).
6. Toda regra de cálculo com teste; refatoração em commit separado de funcionalidade; limites de
   500 linhas por arquivo, 100 por função, complexidade 20.
7. Visual só pelo `docs/design.md`; cor nunca é a única informação.
8. **Commit** ao fim de cada pedido concluído; **push só quando o dono pedir**.

## 10. Processo por fase (resumo do `CLAUDE.md`)

1. `planejador`: busca o que reaproveitar, plano curto (arquivos, passos, testes, riscos) e ADR se houver
   decisão de arquitetura. Para entradas novas, chamar o `Defender` sobre a **proposta** antes de codar.
2. `implementador` (cálculo) ou `executor` (mecânico) aplicam; `pnpm lint && pnpm typecheck && pnpm test`.
3. Mudança visível: `gerar-evidencias.mjs` → `triagem` → `BOSS`, com as travas do `boss.config.json`;
   registrar em `DEFEITOS.md`.
4. Fechamento do bloco: `arquiteto` → `Defender` (até 5 rodadas) → `Eren` quando houver superfície nova
   → faxina (`/simplify`, `/code-review`) → commit.
5. Atualizar o roadmap do README e este arquivo se o escopo mudar.

## 11. Definição de pronto (app completo)

- Fases 1 a 9 entregues com seus critérios de aceite.
- Fluxo ponta a ponta com dados sintéticos: criar projeto → importar DXF → propor e ajustar arames →
  emitir formulário e planilha → importar levantamento (planilha e foto) → mapa e classes → desenhar
  áreas → cenários e comparação → quantitativos de tela e argamassa → relatório PDF e exportações.
- Gates verdes, BOSS `APROVADO`, Defender `SEGURO`, Eren `RESISTIU` na última rodada de cada bloco.
- Nenhum dado real no histórico do git.

## 12. Perguntas em aberto ao dono do produto

Não decida sozinho; pergunte quando a fase chegar:

1. A convenção `t = m − d₀` confere com a prática de campo (o arame fica afastado da face de projeto
   pelo valor de partida)?
2. O "afastamento de 5 cm entre telas" do projeto de exemplo é **transpasse** ou **espaçamento**?
3. Largura das faixas de tela de projeto (fundo de viga, topo de viga, eixo de laje, pilar).
4. O plano de acabamento pode variar por pavimento (e com que tolerância de prumo), ou só por fachada?
5. Quantos pontos por arame e pavimento a equipe mede de fato (um na alvenaria e um na estrutura, ou
   mais)?
6. Como a equipe identifica arames em campo (numeração por fachada, letras)? Isso define o formulário.
7. Formato preferido do relatório (A4 retrato, A3 paisagem) e exportação para o CAD (DXF com quais
   camadas).
8. Licença do repositório (MIT, Apache-2.0 ou outra) antes da primeira contribuição externa.
