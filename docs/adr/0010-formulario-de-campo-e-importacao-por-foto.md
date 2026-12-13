# ADR 0010: Formulário de campo em PDF e importação por foto

Status: aceito. Fase 7 do [PROMPT-APP](../PROMPT-APP.md), com o pedido do usuário de levar a
**distância entre arames** no formulário.

## Decisão

### Formulário (PDF A4, papel branco)

- Pacote novo `packages/forms` (adaptador, TypeScript puro, sem DOM): layout, escritor de PDF,
  gerador de QR e visão (marcadores, homografia, leitura de tinta). O `core` só ganha a regra de
  posição dos arames.
- **PDF escrito à mão** (objetos, fonte Helvetica padrão, retângulos e texto), sem biblioteca nova:
  determinístico, sem metadados (nem autor, nem data de criação, nem produtor). Texto da obra só
  no corpo da folha (nome da fachada e dos pavimentos), nunca no nome do arquivo.
- Cada folha tem **quatro marcadores** quadrados pretos nos cantos, um **QR** com o identificador
  `fassad:1:<projeto>:<fachada>:<folha>:<total>:<código>` (ids aleatórios, sem nome nem endereço), o número
  da folha também em texto, e **caixas por dígito** (inteiros em mm).
- **Folhas de distância** primeiro: por arame, a distância ao arame anterior (5 dígitos), com o
  valor previsto impresso ao lado; o primeiro arame é a referência e não tem caixa.
  **Folhas de medidas** depois: por arame × pavimento × base, em grupos de pavimentos por folha
  (3 dígitos, ou mais se o teto de medida do perfil exigir). Base de estrutura só aparece se o perfil
  define a faixa de estrutura. Teto de 200 folhas por fachada.
- Campo de observação em branco no rodapé da folha (papel; não é lido).

- O **código** é uma impressão digital curta (FNV-1a, 8 caracteres) das chaves dos campos e dos dígitos
  da folha, também impressa em texto no cabeçalho. Serve só de integridade: se arames, pavimentos ou
  bases mudaram depois da emissão, a folha é recusada ("emita de novo"; sem QR, o usuário digita o
  código impresso).

### Importação por foto

- A foto é decodificada no navegador; só os pixels são usados (EXIF e qualquer metadado são
  descartados, a imagem não é guardada). Limite de 25 milhões de pixels, lado de 16384 px e 30 MB; as dimensões são lidas do cabeçalho
  (PNG, JPEG, WebP) e a imagem gigante é recusada antes de decodificar. Ruído com candidatos a
  marcador demais é recusado.
- **Marcadores:** limiar de Otsu, componentes conexos, quatro blocos quadrados preenchidos nos
  cantos; a homografia leva a foto à página nominal e gera uma página retificada (6 px/mm).
  Sem os quatro marcadores, a foto é recusada com mensagem.
- **QR:** lido com o `BarcodeDetector` do navegador quando existe (local, sem rede). Sem ele ou
  se falhar, o usuário escolhe a folha. QR de outro projeto ou fachada é recusado.
- **Reconhecimento de dígitos: não entra biblioteca nem modelo nesta fase** (decisão aberta do
  PROMPT-APP §8, registrada aqui). O app mede a **tinta** de cada caixa (em branco, preenchida) e
  mostra o **recorte** ao lado de um campo para digitar. Caixa com tinta e sem valor digitado fica
  destacada como pendente; caixa em branco não vira número. Uma leitura automática de manuscrito
  exige escolher modelo e licença: fica para arbitragem do dono, atrás de uma interface
  (`DigitReader`) que devolve texto e confiança por caixa.
- **Conferência obrigatória:** tabela com recorte, tinta, valor digitado, valor anterior e a
  situação (nova, alterada, igual, pendente, inválida). Nada é gravado sem confirmação, e o projeto
  é regravado numa única atualização (conflito de revisão recusa).

### Posição dos arames pelas distâncias

- Cada `x` novo = `x` do arame anterior (já recalculado) + distância lida. Distância vazia mantém o
  espaçamento atual daquele par. O primeiro arame não muda.
- **Arame travado** não se move sem confirmação explícita (caixa na conferência). Distância que
  deixa algum arame fora da largura da fachada ou deixa dois arames na mesma posição **não é
  aplicada**: o plano inteiro é recusado com o motivo.
- Mover arame com medidas muda a superfície interpolada; a confirmação diz quantos arames movem.

## Em aberto para o dono

- Biblioteca e licença do reconhecimento de manuscrito; quantos pontos por arame e pavimento a
  equipe mede (§12 item 5); como a equipe identifica os arames em campo (§12 item 6).

## Emenda

[ADR 0021](0021-pontos-de-medicao-nomeados-com-cota-sobre-o-piso.md) (proposto) passa a folha a N grupos de medida, um por ponto de medição aplicável, com nome e cota no cabeçalho.
