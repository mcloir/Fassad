# Fassad — Comunicação visual

> Guia obrigatório para qualquer tela, componente ou ajuste de interface. O objetivo é um app
> **profissional, sóbrio e moderno**: superfícies planas com contorno fino, cor usada com
> parcimônia (ação e significado), tipografia discreta e os mesmos controles em todas as telas.
> Os parâmetros são **os mesmos do Staterly**, para os projetos terem a mesma identidade.
> Decisão registrada no [ADR 0002](adr/0002-comunicacao-visual-e-temas.md).

## 1. Princípios

1. **Nenhuma cor escrita à mão.** Tela nenhuma usa hexadecimal, `bg-white`, `bg-black` ou cores
   do Tailwind fora de `slate-*` (exceto `red-*` para erro e ação destrutiva). Tudo sai dos tokens
   do tema, para que todos os esquemas de cores e os modos claro e escuro funcionem sozinhos.
2. **Componentes antes de classes.** Use `apps/web/src/ui/kit.tsx`. Só escreva classes soltas
   quando não houver componente, e aí use as peças `ui-*` de `styles.css`.
3. **Cor tem papel.** Destaque (`accent`) é para ação e link; `positive`, `negative` e `attention`
   são para significado. Ícones e textos comuns são neutros.
4. **Sem enfeite.** Nada de gradiente, brilho, sombra colorida ou elemento que cresce ao passar o
   mouse. Sombra só em quem flutua (menu, popup, modal). Movimento curto e só de cor/opacidade.
5. **Mesmo lugar, sempre.** Título no topo, ação principal à direita do título, pesquisa abrindo a
   barra de filtros. O usuário não deve procurar a mesma coisa em lugares diferentes.
6. **Cor nunca é a única informação.** O mapa de espessura e as classes (corte, camada única,
   camadas com tela, fora do admissível) também se distinguem por rótulo, legenda e, no desenho,
   por hachura ou contorno diferente. Isso vale para daltonismo e para impressão em preto e branco.

## 2. Temas e modos

- Definição única em `apps/web/src/ui/theme.ts` (mesmo motor do Staterly, ver
  [ADR 0002](adr/0002-comunicacao-visual-e-temas.md)): `oceano` (padrão),
  `terra`, `areia`, `bosque`, `grafite`, `aurora`, `esmeralda`, `folhagem`, `concreto`, `neon`,
  `confete`, `pop`, `entardecer`, `mare`, `cafe`, `primarias`, `indigo` (uma cor só) e `amanhecer`
  (degradê).
- **Regra de ouro: toda cor do tema sai só da paleta dele.** Um tema é uma lista de cores
  (`palette`); neutros, destaque, positivo, negativo, atenção e séries dos gráficos apontam para
  cores dessa lista (`Src`: índice ou mistura de duas) com uma ênfase (mais clara/escura). Nunca
  escreva um hexadecimal fora de `palette`. O contraste mínimo (texto 4,5:1; séries 1,6:1 sobre o
  cartão) é garantido por código: a cor é escurecida (claro) ou clareada (escuro) até ficar
  legível, então continua sendo uma gradação da mesma cor.
- **Tipos de tema:** `palette` (várias cores), `mono` (`monoTheme(cor)`: uma cor em gradações de
  ênfase) e `gradient` (`gradientTheme([cores])`: os papéis tomam pontos do degradê). Degradê só
  existe nos dados (séries) e na amostra; a interface continua sem gradiente decorativo.
- **Significado sem cor extra:** quando a paleta não tem cores distintas (monocromático, cinzas),
  positivo e negativo se separam pela luminosidade (teste em `theme.test.ts`) e pelo sinal +/−;
  não dependa só da cor.
- **Aplicação do tema:** o estado do tema grava as variáveis CSS no `<html>` com `data-theme` e
  `data-mode` (`themeVars`). A escolha fica nas preferências do usuário.
- Modo: `auto` (segue o sistema), `light` ou `dark`. A variante `dark:` do Tailwind obedece ao
  `data-mode`, não ao sistema. Não use `prefers-color-scheme` em telas.
- **Novo tema ou cor alterada:** edite só `THEMES` em `ui/theme.ts` (só índices da `palette`) e
  rode os testes: `ui/theme.test.ts` reprova o tema que não atingir o contraste mínimo (texto
  4,5:1; texto principal 7:1; séries 1,5:1) nos dois modos, que use matiz de fora da paleta ou que
  tenha séries/positivo e negativo indistinguíveis.
- O relatório em PDF é um documento impresso: papel branco e cores fixas, fora dos temas
  (classe `.report` em `styles.css`).

## 3. Tokens de cor

| Token (classe)                                 | Uso                                             |
| ---------------------------------------------- | ----------------------------------------------- |
| `bg-canvas`                                    | Fundo da página                                 |
| `bg-surface`                                   | Cartões e barras (superior e inferior)          |
| `bg-raised`                                    | Menus, popups, modais, campos, item selecionado |
| `border-line` / `divide-line` / `ring-line`    | Linhas e contornos finos                        |
| `text-slate-900 dark:text-slate-100` (herdado) | Texto principal: não precisa de classe          |
| `text-slate-600 dark:text-slate-300`           | Texto de apoio e ícones                         |
| `text-slate-500 dark:text-slate-400`           | Texto secundário, legendas, dicas               |
| `bg-slate-100 dark:bg-slate-800`               | Realce de linha ao passar o mouse, faixa neutra |
| `border-slate-300 dark:border-slate-700`       | Contorno de controle (campo, botão secundário)  |
| `text-accent` / `bg-accent` + `text-on-accent` | Links e ação principal (texto sobre o destaque) |
| `bg-accent/10`                                 | Fundo de item selecionado ou ativo              |
| `text-positive` / `text-negative`              | Significado favorável / desfavorável            |
| `text-attention`                               | Aviso, pendência, "não salvo"                   |
| `text-red-600` / `bg-red-600`                  | Erro e ação destrutiva                          |

A escala `slate-50…950` é trocada pelos neutros do tema. Em gráficos e no desenho da fachada
(SVG/canvas), pegue as cores dos tokens do tema (hook de cores de gráfico, a criar em
`ui/charts.tsx` com a mesma API do Staterly), nunca com hexadecimal; a ordem das séries é fixa por papel.

### Gráficos e mapa da fachada (proposta inicial)

Papéis fixos, na ordem das séries do tema. A mesma classe tem sempre a mesma cor em todas as telas
(mapa, legenda, quantitativos, comparação de cenários):

| Série | Papel                                         |
| ----- | --------------------------------------------- |
| 1     | Camada única (espessura dentro do admissível) |
| 2     | Corte (espessura abaixo do mínimo)            |
| 3     | Camadas com tela de reforço                   |
| 4     | Fora do admissível (exige o projetista)       |
| 5     | Superfície de controle (levantamento)         |

O mapa de calor contínuo de espessura usa uma rampa de uma única cor do tema (claro a escuro), com
legenda em mm. Esta tabela é uma proposta: a primeira tela de mapa a confirma ou a corrige por ADR.

## 4. Tipografia

Fonte do sistema (`--font-sans`), sem fontes externas. Texto base de 15 px. Não há fonte de marca.

| Papel                         | Classe                                  | Observação                             |
| ----------------------------- | --------------------------------------- | -------------------------------------- |
| Título da página (`h1`)       | nenhuma (20 px, semibold)               | Sempre via `<PageHeader>`; um por tela |
| Título de seção/cartão (`h2`) | nenhuma (16 px, semibold)               | `<h2>` puro ou componente de cartão    |
| Subtítulo (`h3`)              | nenhuma (14 px, semibold)               |                                        |
| Rótulo de grupo               | `ui-eyebrow` (12 px, caixa alta)        | Separa grupos numa lista ou menu       |
| Corpo, controles, tabelas     | `text-sm`                               |                                        |
| Apoio, legenda, dica          | `text-xs` + `ui-muted`                  | `ui-muted` é a cor secundária do texto |
| Micro (selo, rótulo da barra) | `text-[11px]`                           | Único tamanho arbitrário permitido     |
| Número em destaque            | `text-2xl font-semibold tracking-tight` | `text-3xl` só no resultado principal   |

- Pesos: `font-medium` e `font-semibold`. Não use `font-bold` nem outros tamanhos arbitrários.
- Medidas e números em colunas: `tabular-nums`. Medida sempre com unidade e vírgula decimal
  (`12,5 mm`; `38,2 m²`).
- **Títulos:** inicial maiúscula só em substantivos e verbos; artigos, preposições e conjunções
  (de, com, e, o, a…) ficam em minúsculas. Escreva o texto normalmente; não force caixa na mão.

## 5. Forma, espaço e elevação

- **Cantos:** controles `rounded-lg`; cartões `rounded-2xl`; menus e popups `rounded-xl`; selos e
  avatares `rounded-full`. (Os raios foram reduzidos no tema: 6, 12 e 8 px.)
- **Altura dos controles:** sempre `h-control` / `min-h-control` / `w-control` (44 px no toque,
  36 px com mouse). Nunca `h-9`, `h-10`, `h-11` soltos em botão, campo ou seletor.
- **Distância entre cartões:** sempre `gap-4` (16 px), igual na horizontal e na vertical; nunca
  `gap-3`, `gap-5` ou `space-y-5` entre cartões.
- **Espaço:** página com `space-y-4`; dentro do cartão `p-4` e `space-y-2`/`space-y-3`; entre
  controles `gap-2`.
- **Elevação:** cartão não tem sombra (contorno fino). Só `ui-popover` e modais têm sombra.
- **Ícones:** `lucide-react`, `h-5 w-5` (`h-4 w-4` dentro de campo ou texto), `strokeWidth` 1.75–2,
  cor neutra. Colorido só quando indica estado.

## 6. Componentes (`ui/kit.tsx`) e peças (`styles.css`)

O `kit.tsx` do Fassad nasce com a mesma API do Staterly (`PageHeader`, `Card`, `Button`, `Field`,
`Input`, `Select`, `SearchInput`, `Toolbar`, `Segmented`, `Empty`, `ErrorText`). Antes de criar um
componente, o planejador confere se ele já existe lá.

| Precisa de…                       | Use                                                        |
| --------------------------------- | ---------------------------------------------------------- |
| Cabeçalho da tela                 | `<PageHeader title back? action?>`                         |
| Cartão                            | `<Card>` (ou `ui-card` em tag que não pode ser componente) |
| Botão                             | `<Button variant="primary\|secondary\|ghost\|danger">`     |
| Botão só de ícone                 | classe `ui-icon-btn` + `aria-label` e `title`              |
| Campo, seletor                    | `<Field label hint>` com `<Input>` / `<Select>`            |
| Área de texto ou campo avulso     | classe `ui-field`                                          |
| Pesquisa                          | `<SearchInput>` (lupa à esquerda, "x" para limpar)         |
| Barra de filtros                  | `<Toolbar>`                                                |
| Escolha entre 2–4 opções          | `<Segmented>`                                              |
| Menu, popup, balão, tooltip       | classe `ui-popover` (itens com `ui-menu-item`)             |
| Rótulo de grupo                   | classe `ui-eyebrow`                                        |
| Texto secundário (dica, contagem) | classe `ui-muted`                                          |
| Lista vazia / erro                | `<Empty>` / `<ErrorText>`                                  |

Um por tela: um botão `primary` (a ação principal). As demais ações são `secondary` ou `ghost`.

## 7. Estrutura de uma tela

```tsx
<div className="space-y-4">
  <PageHeader title="…" action={<Button variant="ghost">…</Button>} />
  <Toolbar>
    <SearchInput … />   {/* sempre o primeiro item */}
    <Select … />        {/* filtros e ordem depois */}
  </Toolbar>
  <Card>…</Card>
</div>
```

- **Título e ações:** `PageHeader` no topo; ações da tela à direita dele.
- **Pesquisa:** logo abaixo do título, **primeiro item** da barra de filtros, à esquerda, sempre
  com `SearchInput`. Filtros e ordenação vêm depois, na mesma barra.
- **Menus flutuantes:** `ui-popover`, fecham com Esc e ao clicar fora, itens com ícone neutro,
  título e dica.

## 8. Antes de entregar uma tela

- [ ] Conferida em pelo menos dois esquemas de cores, no claro e no escuro.
- [ ] Nenhuma cor, altura de controle ou tamanho de fonte fora deste guia.
- [ ] Título por `PageHeader`; pesquisa (se houver) abrindo a `Toolbar`.
- [ ] Foco visível pelo teclado e `aria-label` em botões só de ícone.
- [ ] Nenhuma informação só por cor (legenda, rótulo ou hachura também).
