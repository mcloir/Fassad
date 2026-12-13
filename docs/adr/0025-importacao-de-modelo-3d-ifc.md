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

## Em aberto para o dono

1. Algum IFC exportado do seu fluxo (Revit, ArchiCAD, SketchUp Pro) usa breps ou só extrusões? Isso
   decide a opção A ou B. Os arquivos reais **não** entram no repositório; basta dizer as classes e
   representações presentes (ou gerar um sintético equivalente).
2. SketchUp Pro com exportação IFC está disponível, ou só OBJ?
3. A fachada costuma ser um plano único ou tem reentrâncias e saques relevantes?
