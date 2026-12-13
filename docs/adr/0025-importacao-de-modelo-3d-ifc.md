# ADR 0025: Importação de modelo 3D (IFC) e seleção de superfícies da fachada

Status: **proposto** (nada implementado). Estende o [ADR 0007](0007-projeto-em-dxf-e-proposta-de-arames.md)
(leitura de DXF e interpretação no núcleo) e **revisa parcialmente** o [ADR 0014](0014-cortes-e-saques.md)
(que adiou o 3D): o app continua 2,5D; o 3D passa a existir só como **entrada**, nunca como modelo de cálculo.

## Contexto

Hoje a fachada nasce de dados digitados, planilha ou DXF 2D de elevação. Projetos em BIM e em SketchUp
são 3D: o usuário teria de gerar a elevação à mão no CAD. Pedido do dono: importar o modelo e **escolher
as superfícies** que compõem a fachada.

- **IFC** (ISO 16739) é aberto e tem semântica (paredes, aberturas, pavimentos, unidades).
- **SketchUp (.skp)** é binário proprietário; o SDK oficial é nativo, sem leitor aberto confiável para
  navegador. Ler `.skp` direto não é viável de forma segura e local-first.
- Parser de terceiros é superfície de ataque (ADR 0007 escolheu parser próprio); aqui a geometria do IFC
  (extrusões, breps, booleanas) torna o parser próprio caro.

## Decisão

### Formatos

1. **IFC** (STEP em texto, `.ifc`): formato principal.
2. **SketchUp**: não lê `.skp`. O usuário exporta do SketchUp para **IFC** (preferido) ou **OBJ** (malha
   triangulada, sem semântica; segunda fase). `.skp`, `.ifczip` e `.ifcxml` são reconhecidos e recusados
   com a orientação de exportar. glTF e DXF 3D ficam fora.

### Arquitetura

- Adaptador novo **`packages/modelo3d`** (sem DOM de projeto, sem rede): lê o arquivo e devolve uma
  **malha neutra** (vértices, triângulos, nome limpo, classe, pavimento de origem, unidade em mm). O
  `core` não conhece IFC.
- **Superfícies candidatas** (núcleo, puro): agrupamento de triângulos coplanares e adjacentes em
  _superfícies_ (normal, área, caixa, classe, nome sanitizado). Tolerâncias angular e de planicidade são
  constantes de **sanidade geométrica**, não parâmetros técnicos nem normativos.
- **Seleção** (tela nova, no fluxo de importar fachada): lista com filtro (pesquisa primeiro), classe,
  área e normal, mais uma vista 3D simples com realce da superfície escolhida (legenda e rótulo; cor nunca
  é a única informação). O usuário marca as superfícies de uma fachada; uma fachada por vez.
- **Projeção para a elevação:** as superfícies marcadas definem o plano de elevação (normal média; o
  usuário pode inverter o sentido). Eixo x ao longo da fachada, y vertical (Z do modelo). O resultado são
  as **mesmas formas neutras por camada do ADR 0007** (contorno, vãos, cotas de pavimento), então
  `Layout`, proposta de arames e quantitativos **não mudam**.
- **Mapeamento classe → elemento** (salvo no perfil, como `dxf.camadas`, vazio por padrão): paredes,
  cortinas e revestimentos → contorno; `IfcOpeningElement`, janelas e portas → vãos; `IfcBuildingStorey`
  (elevação) → pavimentos.
- **Superfícies não coplanares** (reentrâncias, saques): cada plano vira uma fachada própria, ou panos
  com deslocamento por faixa, conforme os ADR 0014 e 0018. Nenhum modelo 3D completo é guardado no
  projeto: só o resultado projetado e os ids neutros.
- Se a projeção de uma superfície marcada sai fora dos limites da fachada ou sem área, é **recusada e
  contada** no relatório, nunca cortada em silêncio.

### Leitor de IFC: decisão a tomar antes de codificar

| Opção | Prós | Contras |
| --- | --- | --- |
| **A. `web-ifc`** (WASM, MPL-2.0) | Geometria completa (extrusões, breps, booleanas); mantido | Dependência de terceiros e WASM: precisa de versão fixa, licença conferida, sem rede, limites de memória |
| **B. Parser próprio** (STEP + subconjunto de geometria) | Sem dependência, no padrão do ADR 0007 | Só cobre extrusão e malha triangulada; modelos com breps ou booleanas viram "não suportado" |

**Recomendação:** começar pela **B restrita** se as exportações de exemplo do dono usarem
`IfcExtrudedAreaSolid` e `IfcTriangulatedFaceSet`; adotar a **A** só se isso não bastar, com ADR próprio de
dependência. A escolha depende de IFC de teste do dono (pergunta aberta abaixo).

### Segurança (entrada não confiável)

- Limites a fixar na implementação: tamanho do arquivo, número de entidades STEP, de vértices e de
  triângulos, profundidade de referências (`#id`) e total expandido, **calculado antes de alocar**; ciclo
  de referências recusado. Leitura linear, para no primeiro limite.
- Texto do arquivo (nomes, descrições, GUIDs, autor, empresa, caminho, `IfcOwnerHistory`,
  `IfcApplication`) **nunca interpretado como HTML**, nunca guardado nem logado; só classe e nome
  sanitizado (sem controle, até 64 caracteres) para a lista de seleção, descartado ao fechar.
- Unidade e escala vêm de `IfcUnitAssignment`, validadas; coordenada finita e dentro do teto do modelo
  (1.000.000 mm) depois da escala. Mensagens de recusa nunca repetem conteúdo do arquivo.
- Fluxo com **Defender antes de implementar** (sobre esta proposta) e ao fechar o bloco; **Eren** no fim.
- Nenhum modelo real no repositório: testes e exemplos usam IFC e OBJ **sintéticos** gerados por código
  em `samples/` (caixa com aberturas, duas fachadas coplanares, reentrância, pavimentos).

## Testes exigidos

- Parser: IFC mínimo válido; unidades mm, cm e m; extrusão e malha triangulada; classe não suportada
  contada e ignorada; `.skp`, `.ifczip`, `.ifcxml` e binário recusados.
- Hostis: arquivo acima do teto, entidades e vértices demais, referência cíclica, `#id` inexistente,
  números `NaN`/infinito, coordenada acima do teto, bomba de expansão recusada antes de alocar, nada do
  arquivo nas mensagens nem nos metadados.
- Núcleo: agrupamento coplanar nos **limites exatos** de tolerância; projeção (plano em x, em z, girado
  45°, normal invertida); vão fora do contorno recusado; resultado idêntico ao do mesmo desenho em DXF
  (equivalência com `Layout` do ADR 0007).
- Tela: seleção vazia, cheia e erro; claro e escuro; desktop e celular (`ROUTES` e cenários no script de
  evidências, com dados sintéticos).

## Consequências

- O app ganha uma segunda entrada de geometria sem mudar o modelo de cálculo (2,5D).
- Aumenta a superfície de ataque: é a maior do projeto depois do DXF com blocos.
- OBJ (SketchUp sem IFC) fica para uma segunda fase, sem semântica: classificação manual na seleção.

## Respostas do dono

1. Não sabe se os IFC usam breps ou extrusões: **tratar como desconhecido**. O leitor tem de aceitar os
   dois casos, então a opção B restrita (só extrusão) **não basta sozinha**.
2. **Não tem SketchUp Pro** (sem exportação IFC). Logo o SketchUp entra por **OBJ**, que passa a ser da
   **fase 1**, junto com o IFC.
3. A fachada **tem reentrâncias e saques**: a seleção de várias superfícies não coplanares é requisito,
   não extra (cada plano vira fachada ou pano com deslocamento por faixa, ADR 0014 e 0018).

## Ajuste de decisão

- **Fase 1:** OBJ (parser próprio, malha triangulada, sem dependência) e a seleção de superfícies com
  reentrâncias. É o que destrava o fluxo SketchUp gratuito e o que cobre breps de qualquer origem.
- **Fase 2:** IFC pela opção A (`web-ifc`), com ADR de dependência, porque geometria desconhecida exige
  o leitor completo. IFC que já traga malha triangulada pode ser lido pela B antes disso.
- A classificação por classe IFC só existe na fase 2; no OBJ o usuário classifica na seleção (contorno,
  vão) e a camada ou grupo do OBJ serve de dica de nome.

## Requisitos de segurança (Defender, rodada 1)

Padrão de referência: `packages/dxf/src/limits.ts` (limites antes de alocar, parada no primeiro limite,
mensagens sem conteúdo do arquivo). O OBJ tem módulo próprio de limites no mesmo estilo.

### Leitor de OBJ (fase 1)

- Só texto UTF-8 sem byte nulo; binário com extensão `.obj` é recusado.
- Limites (valores a fixar na implementação): bytes, linhas, comprimento de linha, vértices, faces,
  vértices por face, **triângulos após a triangulação (calculado antes de alocar)**, grupos e objetos,
  nome com até 64 caracteres. Leitura linear; para no primeiro limite.
- Índices (positivos e negativos) validados contra a contagem já lida; zero, fora de faixa, `NaN` ou
  infinito são recusados. Coordenada finita e dentro do teto de 1.000.000 mm depois da escala.
- `mtllib`, `usemtl`, `map_*` e qualquer referência a arquivo são **ignorados**: nunca abrir nem resolver
  caminho; `.mtl` e texturas não são lidos.
- **Unidade obrigatória, sem padrão silencioso:** o usuário escolhe mm, cm, m ou polegada e confere a
  caixa envolvente (largura e altura em mm) antes de seguir. Escala zero, negativa ou não finita é
  recusada; altura fora de uma faixa plausível gera aviso (constante de sanidade, não normativa). A
  conversão fica só na borda do adaptador; a malha neutra sai sempre em mm.

### Núcleo e desempenho

- Triângulos de área zero ou não finita são descartados e contados antes do agrupamento.
- Agrupamento coplanar por **adjacência de arestas em hash (custo linear)**, com teto de triângulos e de
  superfícies candidatas; lista com virtualização ou paginação; vista 3D com malha limitada ou decimada.
  Parser e agrupamento rodam **fora da thread da UI**, com botão de cancelar.
- Seleção cuja normal média tem comprimento abaixo de um epsilon (sanidade geométrica) é recusada.
  Superfícies de uma mesma fachada ficam dentro de um ângulo máximo do plano; as demais viram fachada
  ou pano próprio. Toda coordenada projetada é validada (finita, dentro do teto) antes do `Layout`.

### Nomes, metadados e persistência

- Nomes de grupo, camada e classe são só texto (escape do React, nunca `dangerouslySetInnerHTML`) e
  vivem **apenas na tela de seleção**: não entram no projeto salvo, no resultado projetado, nos ids,
  nas exportações (CSV, XLSX, PDF, DXF), nos nomes de arquivo, nos logs nem nas mensagens. Ids são do
  app (contador). O rótulo da fachada criada vem do usuário.
- A malha e os nomes são liberados ao confirmar, cancelar ou sair; nada vai para localStorage,
  IndexedDB, cache ou log. O nome do arquivo de origem não entra no projeto. Autor, empresa, caminho e
  aplicação nunca saem do parser.
- A tela de importação avisa que o arquivo é lido só no navegador e deve vir de fonte confiável.

### Repositório

- `.gitignore` cobre `*.obj`, `*.mtl`, `*.ifczip`, `*.ifcxml` e `*.skb`, além de `*.ifc` e `*.skp`.
  Amostras sintéticas entram por lista nominal, com marcador de arquivo sintético e nomes fictícios.

### Fase 2 (IFC): condições para adotar o `web-ifc`

Versão exata no lockfile, sem script de instalação, licença e avisos conferidos; `.wasm` empacotado no
build e conferido por hash (nunca CDN nem URL externa); execução em **Web Worker** dedicado, sem DOM nem
rede, devolvendo só malha neutra revalidada pelo núcleo; CSP restrita (`connect-src 'self'`); limites de
memória e tempo com terminação do worker; cabeçalho `ISO-10303-21` e limites de tamanho e entidades
antes de entregar ao WASM.

### Testes adicionais

OBJ: face gigante, índice negativo e fora de faixa, `NaN`/infinito, coordenada acima do teto, linha
gigante, binário `.obj`, `mtllib ../../x` sem leitura de arquivo, mensagens sem trecho do arquivo, mesma
malha em mm, cm, m e polegada, escala inválida. Núcleo: normais opostas, normal média nula, triângulo
degenerado, saída com `NaN`, limites exatos do epsilon, malha no teto em tempo limitado e acima do teto
recusada antes do agrupamento. Segurança: nome `<img onerror=...>` e `=HYPERLINK(...)` não chegam ao
projeto nem às exportações; metadados fictícios e nome do arquivo ausentes do projeto salvo; teste de
`.gitignore` com as extensões; teste de `samples/` com marcador sintético.
