/**
 * Comunicação visual do Fassad: esquemas de cores (temas) e os tokens que o resto do app usa.
 *
 * Cada tema é uma PALETA (uma cor, num tema monocromático; duas ou mais, num degradê; ou várias).
 * TODA cor que o tema produz (neutros, destaque, positivo, negativo, atenção e séries dos
 * gráficos) sai só dessa paleta: é uma cor dela, uma mistura de duas cores dela ou uma gradação
 * (mais clara/escura, menos saturada) de uma delas. Nada de cor de fora. Cada papel diz de qual
 * cor da paleta nasce e com quanta ênfase; o contraste mínimo (WCAG) é garantido automaticamente
 * escurecendo (modo claro) ou clareando (modo escuro) a cor até ficar legível.
 * Nenhuma tela escreve cor à mão: todas usam os tokens (`bg-canvas`, `bg-surface`,
 * `border-line`, `text-accent`, `slate-*`…), que `themeVars` preenche conforme o tema e o modo.
 */

export const THEME_IDS = [
  'oceano',
  'terra',
  'areia',
  'bosque',
  'grafite',
  'aurora',
  'esmeralda',
  'folhagem',
  'concreto',
  'neon',
  'confete',
  'pop',
  'entardecer',
  'mare',
  'cafe',
  'primarias',
  'indigo',
  'amanhecer',
] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export const DEFAULT_THEME: ThemeId = 'oceano';

export const THEME_MODES = ['auto', 'light', 'dark'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const DEFAULT_MODE: ThemeMode = 'auto';

/** De onde sai uma cor: índice na paleta, ou mistura de duas cores dela `[a, b, fração]`. */
export type Src = number | readonly [a: number, b: number, t: number];

/**
 * Um papel (destaque, positivo…): a cor de origem e a ênfase. Ênfase > 0 afasta a cor do fundo
 * (mais escura no claro, mais clara no escuro); < 0 aproxima (mais suave). O contraste mínimo do
 * papel é aplicado depois, então a ênfase só precisa dizer a intenção.
 */
export interface Role {
  src: Src;
  /** Um número vale nos dois modos; um par é [claro, escuro] (para afinar séries parecidas). */
  emph: number | readonly [light: number, dark: number];
}
const c = (src: Src, emph: Role['emph'] = 0): Role => ({ src, emph });

export type ThemeKind = 'palette' | 'mono' | 'gradient';

export interface ThemeDef {
  /** `mono`: uma cor em várias gradações; `gradient`: degradê entre as cores da paleta. */
  kind: ThemeKind;
  /** Todas as cores do tema, na ordem: também é a amostra do seletor. */
  palette: readonly string[];
  /** Cor que tinge os neutros (papel, meio-tom e tinta); sai da paleta, com menos saturação. */
  neutral: Src;
  accent: Role;
  positive: Role;
  negative: Role;
  attention: Role;
  /**
   * Séries dos gráficos, em ordem fixa de papel (do 1º ao 5º): ver docs/design.md, seção Gráficos.
   */
  series: readonly [Role, Role, Role, Role, Role];
}

/** Tema monocromático: uma só cor, em gradações de ênfase para separar os papéis. */
export function monoTheme(base: string): ThemeDef {
  return {
    kind: 'mono',
    palette: [base],
    neutral: 0,
    accent: c(0, 0.1),
    positive: c(0, -0.4),
    attention: c(0, 0.35),
    negative: c(0, 0.7),
    series: [c(0, -0.3), c(0, 0.65), c(0, -0.6), c(0, 0.3), c(0, 0)],
  };
}

/** Posição (0 a 1) ao longo do degradê entre as cores da paleta. */
function along(n: number, pos: number): Src {
  const x = Math.min(Math.max(pos, 0), 1) * (n - 1);
  const i = Math.min(Math.floor(x), n - 2);
  return [i, i + 1, x - i];
}

/** Tema em degradê: as cores da paleta em sequência; os papéis tomam pontos do degradê. */
export function gradientTheme(colors: readonly string[]): ThemeDef {
  const n = colors.length;
  const g = (pos: number, emph = 0) => c(along(n, pos), emph);
  return {
    kind: 'gradient',
    palette: colors,
    neutral: along(n, 0.5),
    accent: g(0.8, 0.1),
    positive: g(0),
    attention: g(0.67),
    negative: g(1),
    series: [g(0), g(1), g(0.5), g(0.25), g(0.75)],
  };
}

export const THEMES: Record<ThemeId, ThemeDef> = {
  oceano: {
    kind: 'palette',
    palette: ['#4ACDFF', '#00ACFF', '#5899FF', '#B281FF', '#FA46FF'],
    neutral: 2,
    accent: c(1),
    positive: c(0),
    negative: c(4),
    attention: c(2),
    series: [c(1), c(4), c(3), c(0), c(2)],
  },
  terra: {
    kind: 'palette',
    palette: ['#311800', '#B0A934', '#F5BA92', '#7D6839', '#BF4C2D'],
    neutral: 3,
    accent: c(3),
    positive: c(1),
    negative: c(4),
    attention: c(2),
    series: [c(1), c(4), c(2), c(3), c(0)],
  },
  areia: {
    kind: 'palette',
    palette: ['#F2E6CE', '#F2EDE4', '#BFA584', '#D99873', '#A65353'],
    neutral: 2,
    accent: c(4),
    positive: c(2),
    negative: c(4, 0.2),
    attention: c(3),
    series: [c(2, 0.25), c(4), c(3), c(2, -0.2), c([3, 4, 0.5])],
  },
  bosque: {
    kind: 'palette',
    palette: ['#4A5A38', '#707645', '#8C8C7A', '#E6DDCF', '#4B6A88', '#F6E4A6', '#6B1F33'],
    neutral: 2,
    accent: c(0),
    positive: c(4),
    negative: c(6),
    attention: c(5),
    series: [c(1), c(6), c(4), c(2), c(5)],
  },
  grafite: {
    kind: 'palette',
    palette: ['#212121', '#EAEAEA', '#B86B84', '#E0B94F', '#DADADA', '#FFDF7F'],
    neutral: 4,
    accent: c(3),
    positive: c(4),
    negative: c(2, 0.35),
    attention: c(5),
    series: [c(3), c(2), c(4, 0.35), c(3, 0.4), c(0, [0, 0.15])],
  },
  aurora: {
    kind: 'palette',
    palette: ['#FF6AD5', '#C774E8', '#AD8CFF', '#8795E8', '#94D0FF'],
    neutral: 3,
    accent: c(3),
    positive: c(4),
    negative: c(0),
    attention: c(1),
    series: [c(4), c(0), c(2), c(1), c(3)],
  },
  esmeralda: {
    kind: 'palette',
    palette: ['#DFEDF2', '#038C5A', '#02734A', '#014023', '#0D0D0D'],
    neutral: 2,
    accent: c(2),
    positive: c(1),
    negative: c(4, 0.9),
    attention: c(0, 0.2),
    series: [c(1), c(0), c(2, 0.3), c([1, 0, 0.5]), c(4, -0.2)],
  },
  folhagem: {
    kind: 'palette',
    palette: ['#078C03', '#055902', '#034001', '#022601', '#2FD929'],
    neutral: 1,
    accent: c(0),
    positive: c(4),
    negative: c(3),
    attention: c(1, -0.1),
    series: [c(4), c(3, 0.2), c(0), c([0, 4, 0.5]), c(2, -0.2)],
  },
  concreto: {
    kind: 'palette',
    palette: ['#F2F2F2', '#D6D7D2', '#494947', '#403F3C', '#0D0D0D'],
    neutral: 2,
    accent: c(2),
    positive: c(1),
    negative: c(4, [0, 0.55]),
    attention: c(3),
    series: [c(1), c(4, [0, 0.68]), c(2, [-0.2, 0.15]), c(3), c(2, [-0.45, 0.37])],
  },
  neon: {
    kind: 'palette',
    palette: [
      '#A8119E',
      '#8B2A8C',
      '#F5C818',
      '#18F5DC',
      '#08A896',
      '#022859',
      '#D8D8D0',
      '#231F20',
    ],
    neutral: 5,
    accent: c(5),
    positive: c(4),
    negative: c(0),
    attention: c(2),
    series: [c(4), c(0), c(2), c(3), c(1)],
  },
  confete: {
    kind: 'palette',
    palette: [
      '#F25781',
      '#5A1B65',
      '#0583F2',
      '#F4D006',
      '#F2994B',
      '#8F0013',
      '#8DF5E4',
      '#C1A0ED',
      '#A100F5',
    ],
    neutral: 1,
    accent: c(2),
    positive: c(6),
    negative: c(0),
    attention: c(4),
    series: [c(2), c(0), c(7), c(3), c(6)],
  },
  pop: {
    kind: 'palette',
    palette: ['#F0028D', '#8A278D', '#002858', '#054674', '#12CAB5'],
    neutral: 3,
    accent: c(3),
    positive: c(4),
    negative: c(0),
    attention: c(1),
    series: [c(4), c(0), c(1), c(3), c([3, 4, 0.5])],
  },
  entardecer: {
    kind: 'palette',
    palette: ['#65738F', '#785670', '#513B58', '#BD5E53', '#EBA15B'],
    neutral: 0,
    accent: c(1),
    positive: c(0),
    negative: c(3),
    attention: c(4),
    series: [c(0), c(3), c(4), c(1), c([0, 4, 0.5])],
  },
  mare: {
    kind: 'palette',
    palette: ['#253C59', '#5D7A8C', '#99B4BF', '#D9B70D', '#BF8D30'],
    neutral: 1,
    accent: c(0),
    positive: c(1),
    negative: c(4, 0.3),
    attention: c(3),
    series: [c(1), c(4, 0.2), c(3), c(2), c(0)],
  },
  cafe: {
    kind: 'palette',
    palette: ['#E4E2DE', '#C3BCB7', '#89786B', '#872420', '#332019'],
    neutral: 2,
    accent: c(2),
    positive: c(1),
    negative: c(3),
    attention: c([3, 2, 0.5]),
    series: [c(2), c(3), c(1), c(4, -0.2), c([3, 2, 0.5])],
  },
  primarias: {
    kind: 'palette',
    palette: ['#1C1C1C', '#000080', '#4775FF', '#FFD600', '#FF0000'],
    neutral: 1,
    accent: c(1),
    positive: c(2),
    negative: c(4),
    attention: c(3),
    series: [c(2), c(4), c(3), c(1), c(0, -0.2)],
  },
  indigo: monoTheme('#4338CA'),
  amanhecer: gradientTheme(['#F59E0B', '#EC4899', '#6366F1']),
};

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && (THEME_IDS as readonly string[]).includes(v);
}

export function isThemeMode(v: unknown): v is ThemeMode {
  return typeof v === 'string' && (THEME_MODES as readonly string[]).includes(v);
}

type Rgb = readonly [number, number, number];

function toRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Mistura duas cores: `t` = 0 devolve `a`, 1 devolve `b`. */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [toRgb(a), toRgb(b)];
  return toHex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * t) as unknown as Rgb);
}

/** Luminância relativa (WCAG). */
function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre duas cores (1 a 21). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE = '#ffffff';
const BLACK = '#000000';

/** Cores da amostra do seletor: a paleta; no monocromático, suas gradações; no degradê, 5 pontos dele. */
export function swatchColors(theme: ThemeId): string[] {
  const def = THEMES[theme];
  if (def.kind === 'mono') {
    const base = def.palette[0]!;
    return [
      mix(base, WHITE, 0.6),
      mix(base, WHITE, 0.3),
      base,
      mix(base, BLACK, 0.3),
      mix(base, BLACK, 0.55),
    ];
  }
  if (def.kind === 'gradient') {
    return [0, 0.25, 0.5, 0.75, 1].map((p) => paletteColor(theme, along(def.palette.length, p)));
  }
  return [...def.palette];
}

/** Cor da paleta (ou mistura de duas) indicada por `src`. */
export function paletteColor(theme: ThemeId, src: Src): string {
  const p = THEMES[theme].palette;
  return typeof src === 'number' ? p[src]! : mix(p[src[0]]!, p[src[1]]!, src[2]);
}

/** A mesma cor com menos saturação (mistura com o cinza de mesma luminosidade). */
function muted(hex: string, k: number): string {
  const [r, g, b] = toRgb(hex);
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return mix(hex, toHex([y, y, y]), k);
}

/** Aplica a ênfase: > 0 afasta do fundo, < 0 aproxima. */
function emphasize(hex: string, emph: number, dark: boolean): string {
  const far = dark ? WHITE : BLACK;
  const near = dark ? BLACK : WHITE;
  return emph >= 0 ? mix(hex, far, emph) : mix(hex, near, -emph);
}

/** Afasta a cor do fundo (escurece no claro, clareia no escuro) até todos os contrastes baterem. */
function fit(hex: string, bgs: readonly string[], min: number, dark: boolean): string {
  const far = dark ? WHITE : BLACK;
  for (let t = 0; t <= 1; t += 0.01) {
    const out = t === 0 ? hex : mix(hex, far, t);
    if (bgs.every((bg) => contrast(out, bg) >= min)) return out;
  }
  return far;
}

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type NeutralStep = (typeof STEPS)[number];

/** Posição de cada degrau entre as âncoras: [metade (0 = papel→meio, 1 = meio→tinta), fração]. */
const RAMP: Record<NeutralStep, readonly [0 | 1, number]> = {
  50: [0, 0],
  100: [0, 0.05],
  200: [0, 0.15],
  300: [0, 0.3],
  400: [0, 0.66],
  500: [0, 1],
  600: [1, 0.3],
  700: [1, 0.5],
  800: [1, 0.71],
  900: [1, 0.87],
  950: [1, 1],
};

/** Quanto a cor-base dos neutros perde de saturação (para o texto não ficar berrante). */
const NEUTRAL_MUTE = 0.6;

/** Âncoras dos neutros, todas derivadas da cor-base escolhida na paleta. */
function neutralAnchors(theme: ThemeId): [paper: string, mid: string, ink: string] {
  const tint = muted(paletteColor(theme, THEMES[theme].neutral), NEUTRAL_MUTE);
  const paper = mix(WHITE, tint, 0.05);
  const ink = mix(tint, BLACK, 0.93);
  // Meio-tom: a própria cor, escurecida (ou clareada, se já for escura demais) até o contraste
  // sobre o papel ficar em ~4,8: legível como texto secundário no claro e no escuro.
  let mid = tint;
  if (contrast(tint, paper) < 4.8) {
    for (let t = 0.01; contrast(mid, paper) < 4.8 && t <= 1; t += 0.01) mid = mix(tint, BLACK, t);
  } else {
    for (let t = 0.01; t <= 1; t += 0.01) {
      const next = mix(tint, paper, t);
      if (contrast(next, paper) < 4.8) break;
      mid = next;
    }
  }
  return [paper, mid, ink];
}

/** Escala de neutros do tema, nos mesmos degraus do Tailwind (50 a 950). */
export function neutralRamp(theme: ThemeId): Record<NeutralStep, string> {
  const [paper, mid, ink] = neutralAnchors(theme);
  const out = {} as Record<NeutralStep, string>;
  for (const step of STEPS) {
    const [half, t] = RAMP[step];
    out[step] = half === 0 ? mix(paper, mid, t) : mix(mid, ink, t);
  }
  return out;
}

/** Cores resolvidas de um tema num modo: é isto que as telas e os gráficos consomem. */
export interface ThemeColors {
  neutral: Record<NeutralStep, string>;
  /** Fundo da página. */
  canvas: string;
  /** Fundo de cartões e barras. */
  surface: string;
  /** Fundo de menus, popups e campos (um nível acima do cartão). */
  raised: string;
  /** Linhas e bordas finas. */
  line: string;
  accent: string;
  /** Texto sobre a cor de destaque (botão principal). */
  onAccent: string;
  /** Texto sobre as cores de significado (selos e faixas preenchidas). */
  onPositive: string;
  onNegative: string;
  onAttention: string;
  positive: string;
  negative: string;
  attention: string;
  series: readonly string[];
}

/** Contraste mínimo do texto de cor (destaque e significado) e das séries sobre o cartão. */
const MIN_TEXT = 4.6;
const MIN_SERIES = 1.6;

export function themeColors(theme: ThemeId, dark: boolean): ThemeColors {
  const def = THEMES[theme];
  const n = neutralRamp(theme);
  const canvas = dark ? n[950] : n[50];
  const surface = dark ? n[900] : WHITE;
  const raised = dark ? mix(n[900], n[800], 0.5) : WHITE;
  // Fundos sobre os quais as cores precisam ser legíveis.
  const bgs = [canvas, surface, raised];
  const role = (r: Role, min: number, onBgs: readonly string[] = bgs) =>
    fit(
      emphasize(
        paletteColor(theme, r.src),
        typeof r.emph === 'number' ? r.emph : r.emph[dark ? 1 : 0],
        dark,
      ),
      onBgs,
      min,
      dark,
    );
  const accent = role(def.accent, MIN_TEXT);
  const positive = role(def.positive, MIN_TEXT);
  const negative = role(def.negative, MIN_TEXT);
  const attention = role(def.attention, MIN_TEXT);
  // Sobre uma cor preenchida, vale o texto (branco ou tinta) de maior contraste.
  const on = (bg: string) => (contrast(WHITE, bg) >= contrast(n[950], bg) ? WHITE : n[950]);
  return {
    neutral: n,
    canvas,
    surface,
    raised,
    line: dark ? n[800] : n[200],
    accent,
    onAccent: on(accent),
    onPositive: on(positive),
    onNegative: on(negative),
    onAttention: on(attention),
    positive,
    negative,
    attention,
    series: def.series.map((r) => role(r, MIN_SERIES, [canvas, surface])),
  };
}

/** Variáveis CSS do tema (as mesmas declaradas em `styles.css`), prontas para o `<html>`. */
export function themeVars(theme: ThemeId, dark: boolean): Record<string, string> {
  const c = themeColors(theme, dark);
  const vars: Record<string, string> = {
    '--color-canvas': c.canvas,
    '--color-surface': c.surface,
    '--color-raised': c.raised,
    '--color-line': c.line,
    '--color-accent': c.accent,
    '--color-on-accent': c.onAccent,
    '--color-positive': c.positive,
    '--color-negative': c.negative,
    '--color-attention': c.attention,
    '--color-on-positive': c.onPositive,
    '--color-on-negative': c.onNegative,
    '--color-on-attention': c.onAttention,
  };
  c.series.forEach((color, i) => (vars[`--color-series-${i + 1}`] = color));
  for (const step of STEPS) vars[`--color-slate-${step}`] = c.neutral[step];
  return vars;
}
