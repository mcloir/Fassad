# ADR 0004 — Levantamento de campo: planilha-modelo, importação e digitação

- **Status:** aceito
- **Data:** 2026-12-12
- **Fase:** 2 (PROMPT-APP §6)

## Contexto

A equipe de campo mede, em cada arame, a distância até a base em cada pavimento e tipo de base. O app
precisa emitir uma planilha-modelo a partir do projeto, receber a planilha preenchida (arquivo não
confiável) e permitir digitar as medidas direto numa grade. Exportações precisam neutralizar fórmulas.

## Decisão

### Onde fica cada parte

- **`packages/core/src/survey.ts`** (TypeScript puro): as linhas da planilha a partir do projeto
  (`surveyRows`), a leitura de uma tabela já extraída do arquivo (`readSurveyTable`, que devolve o
  relatório e o projeto com as medidas aplicadas) e as regras de valor (medida, data, observação).
  Toda regra tem teste, com os limites exatos.
- **`packages/planilha`** (novo pacote, adaptador, TypeScript puro sem DOM nem arquivo): converte
  tabela ↔ bytes. `writeCsv`/`readCsv` e `writeXlsx`/`readXlsx`. Fica fora do `core` porque é formato
  de arquivo (regra do CLAUDE.md), e fora do app web para o Android futuro reaproveitar.
- **App web:** cartão "Levantamento de campo" no projeto (baixar XLSX, baixar CSV, importar), tela de
  conferência da importação, grade de digitação por fachada e cartão de arames na fachada.

### Planilha-modelo

- Uma linha por ponto **arame × pavimento × base** (alvenaria e estrutura), de todas as fachadas,
  ordenadas por fachada, arame (x crescente), pavimento (de baixo para cima) e base. Medidas, datas e
  observações já existentes vêm preenchidas.
- Colunas, nesta ordem: `Chave (não altere)`, `Fachada`, `Pavimento`, `Cota do piso (m)`, `Arame`,
  `Posição do arame (m)`, `Base`, `Medida (mm)`, `Data (dd/mm/aaaa)`, `Observação`. A importação
  localiza as colunas pelo texto do cabeçalho, então reordenar colunas não quebra. Cota e posição
  servem à equipe (onde está o ponto) e à conferência.
- **Chave:** `idFachada:idPavimento:idArame:base`, exatamente 4 partes (ids no formato do modelo, sem
  `:`), até 200 caracteres. É ela que liga a linha ao ponto, por igualdade exata com as chaves do
  projeto, indexadas num `Map` (nunca objeto comum). Nomes de fachada, pavimento, arame, a base, a cota
  do piso e a posição do arame (tolerância de 0,005 m) também são conferidos: se não baterem, a linha é
  rejeitada ("a linha não confere com o projeto; emita uma planilha nova"). Assim, planilha emitida
  antes de mover um arame ou mudar a altura de um pavimento não grava medida no ponto errado
  (prioridade: correção dos números).
- **Rótulos de arame únicos e posições distintas por fachada** passam a ser regra do modelo
  (`checkFacade`), para a conferência por nome não ser ambígua.
- **XLSX:** duas abas de nome fixo, `Levantamento` e `Instruções` (nunca o nome do projeto). A aba de levantamento tem o cabeçalho congelado, a
  coluna de chave oculta, e **proteção de planilha sem senha** com só `Medida`, `Data` e `Observação`
  desbloqueadas: evita edição acidental das chaves sem fingir segurança (a proteção do Excel não é
  controle de acesso). A coluna de data tem formato texto, para o Excel não converter. Entradas do ZIP
  exatamente: `[Content_Types].xml`, `_rels/.rels`, `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`,
  `xl/styles.xml`, `xl/worksheets/sheet1.xml`, `xl/worksheets/sheet2.xml`. Sem `docProps` (nenhum
  autor, empresa nem caminho), sem nomes definidos, sem comentários; data dos itens do ZIP fixa no dia
  da emissão. Texto sempre como string em linha
  (`<c t="inlineStr"><is><t xml:space="preserve">`), nunca `<f>`.
- **Escritor XML único:** todo texto de nó e de atributo passa por uma só função de escape (`&`, `<`,
  `>`, `"`, `'`); caracteres que o XML 1.0 não aceita (controles além de TAB, LF e CR, substitutos
  soltos, U+FFFE e U+FFFF) são removidos antes de escrever. Nenhum XML é montado concatenando texto cru;
  nomes de aba e de entrada são constantes. Um teste emite nomes com `<f>=1+1</f>`, `]]>`, `&`, aspas e
  controles, relê pelo leitor próprio e confere o texto idêntico e a ausência de `<f>`.
- **CSV:** UTF-8 com BOM, separador `;` (padrão do Excel em pt-BR), fim de linha CRLF. As instruções
  vêm em linhas iniciadas por `#` antes do cabeçalho; a importação ignora tudo antes do cabeçalho.
- **Nome do arquivo:** `fassad-levantamento-AAAA-MM-DD.xlsx` / `.csv` (neutro, como no ADR 0003).
- **Neutralização de fórmulas** numa única função (`neutralize`, no pacote `planilha`) usada por todo
  escritor de célula de texto, CSV e XLSX, em todas as colunas (chave, nomes, observação, instruções):
  se o texto começar com tabulação, CR ou LF, ou se, ignorados espaços e caracteres de controle
  iniciais, começar com `=`, `+`, `-` ou `@`, recebe um apóstrofo na frente. Números (medida, cota,
  posição) são escritos como número no XLSX. Na importação, só o padrão exato (um apóstrofo seguido
  de texto que seria neutralizado) perde o apóstrofo; reexportar neutraliza de novo, então a ida e
  volta nunca reintroduz fórmula.
- **Aviso de origem:** o cartão de importação e a tela de conferência mostram, fixo: "Importe só
  planilhas emitidas por este app e recebidas de quem você conhece. As medidas só são gravadas depois
  que você confirmar." A conferência mostra o nome do arquivo escolhido (como texto) e o total de pontos
  que mudarão; "Gravar medidas" fica desabilitado quando não há linha aceita.
- O arquivo emitido contém os nomes das fachadas, pavimentos e arames (dado de projeto): o cartão avisa
  que ele deve ser guardado como o próprio projeto. As instruções não têm URL.

### Regras de valor na importação

- **Medida:** número no XLSX (finito, arredondado a 0,01 mm; `-0` é recusado), ou texto, sem os
  espaços das pontas, que case com `^\d{1,5}([.,]\d{1,2})?$` (`140`, `140,5`, `140.25`; regex ancorada
  sem retrocesso). Texto como `1.400`, `1E3`, `0x10`, `140,255`, `NaN` ou com vírgula e ponto juntos é
  **rejeitado**, com o motivo "use vírgula para decimais, sem ponto de milhar". Faixa fechada 0 a
  10.000 mm (a mesma do modelo).
- **Medida em branco:** a linha é ignorada e o ponto fica como está (a planilha nunca apaga medida;
  apagar é na grade). Contada como "em branco" no relatório.
- **Data:** `dd/mm/aaaa`, `aaaa-mm-dd` ou número de série de data do Excel (sistema 1900), com ano de
  1900 a 2100 e dia que existe no calendário (30/02 é recusado; séries antes de 61, a partir de
  1º/3/1900, são recusadas, o que evita o falso 29/02/1900 do Excel); em branco mantém a data
  existente. Data inválida rejeita a linha. O modelo não proíbe data futura; a regra não inventa uma.
- **Observação:** mesmas regras do modelo (até 500 caracteres, sem caracteres de controle nem de
  direção de texto); em branco mantém a existente.
- **Chave repetida** na planilha: a primeira vale, as seguintes são rejeitadas.
- **Relatório:** linhas aceitas, em branco, rejeitadas (número da linha e motivo, sem repetir o
  conteúdo da célula), **pontos já medidos que mudarão de valor** (listados à parte, com os nomes vindos
  do projeto, nunca do arquivo) e pontos que continuam sem medida. As listas mostram até 200 linhas e o
  total. **Nada é gravado sem o usuário confirmar** ("Gravar medidas"). O projeto resultante passa por
  `checkEdit` antes de gravar.
- **Concorrência:** a conferência guarda a revisão do projeto (ADR 0003) em que foi calculada. Ao
  gravar, se a revisão atual for outra (edição na grade ou em outra aba), a gravação é recusada e o
  usuário importa de novo. A gravação usa a transação única com conferência de revisão do ADR 0003.
- Nenhum conteúdo de célula vai para console, log ou mensagem de erro.

### Arquivo não confiável (limites)

- Tamanho do arquivo: até 20 MB (o mesmo do ADR 0003), conferido antes de ler.
- Tabela: até 100.001 linhas e 50 colunas; célula até 1.000 caracteres; até 1 milhão de células lidas.
  Passou, recusa com mensagem genérica.
- **CSV:** só UTF-8 (BOM opcional); separador detectado na linha do cabeçalho (`;`, `,` ou tabulação);
  leitor de passagem única, aspas conforme RFC 4180; aspas sem fechar recusam o arquivo.
- **ZIP do XLSX:** o pacote `planilha` lê o diretório central por conta própria e recusa: mais de 64
  entradas, nome repetido, entrada criptografada (bit 0 do flag), método diferente de 0 (guardado) e 8
  (deflate), ZIP64 ou tamanhos `0xFFFFFFFF`, cabeçalho local que não confere com o central, e falta das
  entradas esperadas. Só entradas de nome exato são lidas (`xl/workbook.xml`,
  `xl/_rels/workbook.xml.rels`, `xl/sharedStrings.xml` se existir e a aba escolhida pelas relações,
  com alvo dentro de `xl/worksheets/`). A descompressão usa só a classe de fluxo `Inflate` do `fflate`,
  síncrona e sem Worker, alimentada em pedaços de 4 KB; os bytes de saída são contados a cada pedaço e
  a leitura aborta ao passar de **32 MB por entrada** ou **64 MB no total**, ou de razão 1.100:1 por
  entrada (acima do máximo possível do deflate). O tamanho declarado no ZIP não é confiado.
- **XML:** leitor próprio, tokenizador linear de passagem única com `indexOf`, sem recursão e sem regex
  sobre o documento inteiro, só para o subconjunto de SpreadsheetML usado (`<sheet>`,
  `<Relationship>`, `<si>`, `<c>`, `<v>`, `<is>`, `<t>`). Só UTF-8 (declaração de outra codificação ou
  BOM de UTF-16 recusa). `<!DOCTYPE` e `<!ENTITY` em qualquer caixa, em qualquer lugar do texto
  (inclusive comentário), recusam o arquivo; `<![CDATA[` também recusa (o Excel não gera). Comentários e
  instruções de processamento são pulados. Profundidade máxima 32; atributo até 1.000 caracteres;
  texto por nó até 32.767 (limite do Excel). Decodifica só as 5 entidades padrão e referências
  numéricas válidas (até U+10FFFF, sem substitutos e sem controles além de TAB, LF e CR). Fórmulas
  (`<f>`) são ignoradas: vale o valor em cache `<v>`.
- **Células esparsas:** a referência `r` de cada célula é validada (`^[A-Z]{1,3}[1-9]\d{0,6}$`) e o
  índice conferido contra os limites **antes** de guardar qualquer coisa; `<dimension>` é ignorado; as
  linhas são guardadas por índice, sem alocar pela posição. `sharedStrings` até 1 milhão de itens; o
  texto total já é limitado pelo teto da entrada.
- Texto lido nunca vira HTML (React escapa; nenhuma `dangerouslySetInnerHTML`). Mensagens de erro
  não repetem conteúdo do arquivo.

### Digitação direta (grade)

- Por fachada: linhas = pavimentos (de cima para baixo, como a fachada), colunas = arames (x
  crescente), com escolha da base (Alvenaria | Estrutura). Cada célula é um campo de medida em mm.
- Teclado: setas para cima e para baixo trocam de pavimento; setas para os lados trocam de arame quando
  o cursor está no início ou no fim do texto; Enter grava e desce; Esc desfaz a edição da célula.
- Grava ao sair da célula (ou Enter) se o valor mudou e é válido; valor inválido fica marcado na célula
  com mensagem, sem gravar. Apagar o conteúdo grava medida vazia (`null`). Medida digitada recebe a
  data do dia (o levantamento é de campo; a data é editável na planilha).

### Arames

Para o levantamento funcionar em projeto criado do zero, a fachada ganha um cartão de arames simples
(rótulo e posição x em m; adicionar, editar, remover — remover apaga os pontos do arame, com
confirmação). A proposta automática e o travamento ficam na Fase 4. Rótulo com as regras do modelo
(até 12 caracteres, uma linha, sem controle nem direção de texto, único na fachada); posição em m
convertida para mm só na borda (`parseMToMm`, arredondada ao mm), finita, dentro da largura e sem
repetir a de outro arame. Todo campo mostra a unidade no rótulo. Tudo passa por `checkEdit`.

### Dependência

- `fflate` **0.8.3**, versão exata, com hash de integridade no `pnpm-lock.yaml` (sem dependências,
  sem script de instalação, fora de `onlyBuiltDependencies`). Pelo registro do npm consultado em
  12/12/2026, a 0.8.4 foi publicada em 07/12/2026; preferimos a versão estável de uso amplo.
  Atualização passa por revisão e por `pnpm audit --prod`, rodado ao fechar o bloco.
- Só importações nominais de `Inflate`, `zipSync`, `strFromU8` e `strToU8` (e `unzipSync`, só em testes); um teste do repositório falha se outro nome do
  `fflate` for importado (as variantes assíncronas usam Worker por `blob:`) ou se a CSP ganhar `blob:`
  em `script-src` ou `worker-src`.

### Dados sintéticos

- `samples/levantamento-sintetico.csv` e `.xlsx`: planilha do projeto sintético preenchida, e
  `samples/levantamento-com-erros.csv`: linhas inválidas de propósito (medida ambígua, fora da faixa,
  chave inexistente, nome que não confere, data inválida, chave repetida). Todas geradas por código a
  partir do projeto sintético; um teste compara os bytes com o gerador (regenerar com
  `ATUALIZAR_AMOSTRAS=1`), confere a lista exata de entradas do ZIP (sem `docProps`) e que o nome do
  projeto não aparece fora das células de dados. Amostra feita à mão não passa no teste.

## Consequências

- O fluxo emitir → preencher → importar funciona com dados sintéticos e não depende de serviço externo.
- Renomear fachada, pavimento ou arame depois de emitir a planilha faz as linhas serem rejeitadas; o
  relatório orienta a emitir uma planilha nova.
- Gravar a cada célula regrava o projeto inteiro no IndexedDB; aceitável nos limites atuais. Se ficar
  lento, revisitar com gravação em lote (novo ADR).

## Emenda

[ADR 0021](0021-pontos-de-medicao-nomeados-com-cota-sobre-o-piso.md) (proposto) renomeia a coluna "Base" para "Ponto de medição" (a importação aceita o cabeçalho antigo) e acrescenta a coluna "Cota do ponto (mm)".
