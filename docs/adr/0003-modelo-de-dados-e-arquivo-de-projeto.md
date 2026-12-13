# ADR 0003 — Modelo de dados, armazenamento local e arquivo de projeto

- Status: aceito
- Data: 2026-12-12

## Contexto

A Fase 1 ([PROMPT-APP §6](../PROMPT-APP.md)) pede o modelo de dados com esquemas validados, a
persistência local (navegador e arquivo exportável) e um gerador de dados sintéticos. O app não tem
backend; o arquivo de projeto circula entre pessoas e máquinas e é **entrada não confiável** na volta.
O §8 deixou em aberto "formato do arquivo de projeto e IndexedDB".

## Decisão

### Modelo (em `packages/core`, TypeScript puro)

```
Projeto ─ perfil (parâmetros) ─ fachadas[] ─ pavimentos[] (cota do piso, altura)
                                           ─ arames[] (rótulo, x, travado)
                                           ─ pontos[] (arame × pavimento × base, medida|null, data, observação)
                                           ─ vãos[] (polígono)
        ─ cenários[] (por ora só id, nome e observação; a Fase 6 acrescenta as decisões)
```

- Medidas e coordenadas em **mm**; x da esquerda para a direita a partir do canto inferior
  esquerdo da fachada; y de baixo para cima. Datas em ISO 8601.
- A medida de um ponto é `number | null`: `null` é **sem medida** (lacuna), nunca zero.
- Um ponto é único por (arame, pavimento, base) com base `alvenaria | estrutura`. Isso cobre "até
  dois pontos por pavimento" (§4.3) sem fechar a pergunta 5 do §12: se a equipe medir mais, a chave
  ganha um índice numa versão nova do formato.
- O rótulo do arame é texto livre (até 12 caracteres), para não fechar a pergunta 6 do §12.
- O valor de partida `d₀` tem um padrão no perfil e pode ser sobrescrito por fachada.
- O **perfil de parâmetros** segue o §5. O que o §5 marca "a definir" é `null` até o usuário
  preencher. O "afastamento entre telas" do projeto de exemplo fica com esse rótulo neutro
  (`afastamentoEntreTelasMm`) até o dono responder a pergunta 2 do §12. O perfil de exemplo é
  rotulado como exemplo na interface.
- Validação do perfil: `0 < mínimo ≤ máximo da camada ≤ máximo total`; camada final alvo entre o
  mínimo e o máximo da camada; distâncias e larguras positivas; perda entre 0 e 100 %.

### Arquivo de projeto

- JSON em UTF-8, extensão `.fassad.json`, envelope
  `{ "formato": "fassad-projeto", "versao": 1, "projeto": { … } }`. Perfil avulso:
  `{ "formato": "fassad-perfil", "versao": 1, "perfil": { … } }`.
- Validação na importação, nesta ordem: tamanho do arquivo (até **20 MB**) → profundidade → `JSON.parse` →
  envelope e versão → esquema Zod **estrito** (chave desconhecida recusa o arquivo) → referências
  (ids únicos; ponto aponta para arame e pavimento existentes; arame dentro da largura) → limites
  de quantidade (fachadas, pavimentos, arames, pontos, vãos, vértices, cenários) e de texto (nome
  até 120 caracteres, observação até 500, sem caracteres de controle exceto quebra de linha).
- Números: finitos, dentro de faixas de sanidade de entrada (coordenadas até 1 km; medida de 0 a
  10 m). Essas faixas só barram lixo e não são parâmetro técnico.
- Recusa com mensagem curta e genérica em português, **sem eco do conteúdo do arquivo** (nada de
  repetir nome, texto ou caminho). Nada é gravado antes de o arquivo passar inteiro.
- Importar um projeto cujo id já existe cria uma cópia com id novo; nunca sobrescreve em silêncio.
- Versões futuras do formato terão migração explícita `v1 → v2` em `core`; versão maior que a
  conhecida é recusada.
- Nome do arquivo exportado: `fassad-projeto-AAAA-MM-DD.fassad.json` (sem nome de projeto, cliente
  ou obra). O JSON não leva autor, máquina nem caminho.

### Armazenamento no navegador

- **IndexedDB**, banco `fassad`, versão 1, com dois depósitos: `projetos` (um registro por projeto,
  o mesmo objeto do arquivo, chave `id`) e `preferencias` (registro único: tema e modo).
- O app grava a cada alteração confirmada (sem botão "Salvar"); o registro lido do IndexedDB passa
  pelo mesmo esquema do arquivo antes de ser usado.
- **Preferências** (tema, modo) ficam no mesmo banco local dos projetos, **fora** do arquivo
  exportado: o arquivo vai para outras pessoas e não deve impor a aparência de quem o enviou. Nada
  em `localStorage`.
- O acesso ao IndexedDB fica num adaptador em `apps/web` (`storage/`), atrás de uma interface
  pequena (`listar`, `ler`, `gravar`, `excluir`, preferências), para o app Android futuro trocar o
  adaptador e manter o `core`.

### Dependências

- `zod` 4.6.7 (esquemas, no `core`: puro, sem DOM) e `react-router` 8.5.3 (rotas da web), as mesmas
  versões do Staterly, fixadas no lockfile. Sem biblioteca de IndexedDB: a API nativa basta.

### Dados sintéticos

- Gerador com semente fixa em `packages/core/src/samples/` (gerador pseudoaleatório próprio, sem
  `Math.random`): edifício fictício "Edifício Exemplo" com 4 fachadas (Norte, Sul, Leste, Oeste),
  12 pavimentos, janelas e medidas com ressaltos e reentrâncias. O arquivo gerado fica em
  `samples/projeto-sintetico.fassad.json`, conferido por teste (atualizar com `vitest -u`).
- O app oferece "Criar projeto de exemplo", que usa o mesmo gerador (e serve às evidências).

### Segurança (revisão do `Defender` sobre esta proposta)

- **Só o objeto devolvido pelo Zod** é usado depois da validação; o JSON bruto nunca é espalhado,
  mesclado nem usado como mapa. Chave desconhecida (inclusive `__proto__`, `constructor`) recusa o
  arquivo. Buscas por id usam `Map`/`Set`.
- **Antes do `JSON.parse`:** tamanho real do texto lido (até 20 MB) e profundidade de aninhamento
  (até 32 níveis, por varredura linear que ignora o conteúdo das strings). Os limites de
  quantidade ficam no próprio esquema (`.max`), em `LIMITS` de `core/model.ts`: 50 fachadas,
  200 pavimentos, 500 arames, 100 000 pontos e 5 000 vãos por fachada, 200 vértices por vão,
  100 cenários.
- **Geometria:** largura e alturas maiores que zero; pavimentos sem sobreposição; vão com 3 a 200
  vértices, área maior que zero e dentro da largura e da altura da fachada; arame dentro da
  largura; datas ISO válidas. Medida **0 é aceita** (distância válida: o arame encosta na base);
  só `null` é lacuna. Números não finitos (possíveis num registro do IndexedDB) são recusados.
- **Texto livre** é sempre exibido como texto pelo React; `dangerouslySetInnerHTML` é proibido por
  lint. A neutralização de fórmulas vale para as exportações CSV/XLSX (Fase 2).
- **Importação com conferência:** antes de gravar, o app mostra o que o arquivo traz (contagens de
  fachadas, pavimentos, arames e pontos) e avisa que o arquivo é de origem externa; o perfil
  avulso também é mostrado antes de ser aplicado. Nada é gravado sem confirmação.
- **Gravação atômica e concorrência:** cada gravação é uma transação única. O registro no
  IndexedDB leva uma `revisao` (inteiro, fora do arquivo exportado); a gravação confere a revisão
  dentro da transação e recusa a desatualizada. Um `BroadcastChannel` avisa as outras abas, que
  recarregam o projeto. `onversionchange` fecha o banco; `onblocked` avisa o usuário. Falha de
  cota vira mensagem genérica, sem perder o que já estava gravado. Os ids internos são de escopo
  do projeto, então a cópia importada só troca o id do projeto.
- **Ids reais** com `crypto.randomUUID()`; o gerador com semente só serve aos dados sintéticos.
  `Math.random` é proibido por lint em `apps/` e `packages/`.
- **Dados em repouso:** o app avisa que os projetos ficam no navegador, sem criptografia, e
  oferece "Apagar todos os dados locais" (com confirmação).
- **Privacidade:** erro de importação vira mensagem genérica, sem o conteúdo do arquivo nem as
  issues do Zod; `console.*` é proibido por lint no código do app e do `core`. A exportação avisa
  que o arquivo leva o nome do projeto e as observações digitadas.
- **Repositório:** `*.fassad.json` fica no `.gitignore`, com exceção só de `samples/`; um teste
  falha se houver arquivo de projeto rastreado fora de `samples/`, e outro confere que o exemplo
  é igual à saída do gerador.
- **CSP:** a política rígida de `vite.config.ts` (só `'self'`, sem rede para fora) continua; um
  teste confere que ela existe e que `connect-src` é só `'self'`.
- **Dependências** com versão exata no `package.json` e no lockfile; nenhuma com script de
  instalação.

## Consequências

- O `core` ganha a dependência `zod`; o resto continua sem DOM.
- O formato do arquivo é contrato público: mudar exige nova versão e migração, registradas em ADR.
- Arquivos grandes demais ou com mais elementos que os limites são recusados mesmo se válidos; os
  limites podem subir por ADR se o uso real pedir.

## Emenda

[ADR 0021](0021-pontos-de-medicao-nomeados-com-cota-sobre-o-piso.md) (proposto) troca a `base` fixa por pontos de medição nomeados com cota sobre o piso e eleva `FORMAT_VERSION` a 2, com migração exata dos arquivos v1. O que está acima vale como modo legado.
