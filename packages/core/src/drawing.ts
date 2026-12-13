/**
 * Elevação de fachada vinda de um desenho (ADR 0007). O `core` não conhece DXF: o adaptador entrega
 * formas neutras por camada, e aqui elas viram contorno, pavimentos, vãos, juntas e zonas de tela,
 * em mm, a partir da origem escolhida. O desenho é entrada não confiável: tudo é conferido e o que
 * não serve é contado no relatório, nunca cortado em silêncio.
 */
import { LIMITS, polygonAreaMm2 } from './model';
import { MAX_COORD_MM, round3 as r3 } from './units';
import type { Profile } from './profile';

export const DRAWING_UNITS = ['mm', 'cm', 'm'] as const;
export type DrawingUnit = (typeof DRAWING_UNITS)[number];
const UNIT_MM: Record<DrawingUnit, number> = { mm: 1, cm: 10, m: 1000 };

export const DRAWING_ELEMENTS = ['contorno', 'pavimentos', 'vaos', 'juntas', 'tela'] as const;
export type DrawingElement = (typeof DRAWING_ELEMENTS)[number];
export type LayerMap = Profile['dxf']['camadas'];

export interface DrawingPoint {
  x: number;
  y: number;
}

/** Uma linha (2 pontos) ou polilinha do desenho, com o nome da camada. */
export interface DrawingShape {
  layer: string;
  closed: boolean;
  points: DrawingPoint[];
}

export interface Drawing {
  shapes: DrawingShape[];
  /** Entidades que o leitor não interpreta (arcos, textos, blocos…): só a quantidade. */
  ignoredEntities: number;
  /** Polilinhas com arco que foram aproximadas por retas. */
  approximatedArcs: number;
  /** Unidade que o arquivo declara, se for uma das três aceitas. */
  suggestedUnit: DrawingUnit | null;
}

export interface LayerSummary {
  name: string;
  shapes: number;
}

/** Camadas do desenho, na ordem em que aparecem, com a quantidade de formas. */
export function drawingLayers(d: Drawing): LayerSummary[] {
  const counts = new Map<string, number>();
  for (const s of d.shapes) counts.set(s.layer, (counts.get(s.layer) ?? 0) + 1);
  return [...counts].map(([name, shapes]) => ({ name, shapes }));
}

/** Elemento a que o mapeamento destina a camada (o primeiro da ordem fixa), ou null. */
export function elementOfLayer(map: LayerMap, layer: string): DrawingElement | null {
  return DRAWING_ELEMENTS.find((e) => map[e].includes(layer)) ?? null;
}

/** Palavras (sem acento, minúsculas) que sugerem o elemento pelo nome da camada; é só sugestão. */
const GUESS: Array<[DrawingElement, RegExp]> = [
  ['contorno', /contorno|fachada|silhueta|outline|\bpared|\bparede|\bwall/],
  ['tela', /\btela\b|tela-|-tela|_tela|reforco/],
  ['juntas', /junta/],
  ['vaos', /vao|esquadria|janela|porta|abertura/],
  ['pavimentos', /pavimento|piso|laje|nivel|niveis/],
];

/** Elemento sugerido para uma camada pelo nome, ou null (o usuário confirma na tela). */
export function guessElement(layer: string): DrawingElement | null {
  const name = layer.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return GUESS.find(([, re]) => re.test(name))?.[0] ?? null;
}

/** Mapeamento da tela: camada → elemento ('' = ignorar). `Map`, porque o nome da camada vem do arquivo. */
export type LayerAssignment = Map<string, DrawingElement | ''>;

/** Mapeamento inicial: o salvo no perfil vence; senão, a sugestão pelo nome; senão, ignorar. */
export function initialAssignment(
  layers: readonly LayerSummary[],
  saved: LayerMap,
): LayerAssignment {
  return new Map(
    layers.map(
      (l) => [l.name, elementOfLayer(saved, l.name) ?? guessElement(l.name) ?? ''] as const,
    ),
  );
}

/** Mapa por elemento a partir da atribuição da tela. */
export function layerMapOf(a: LayerAssignment): LayerMap {
  const out: LayerMap = { contorno: [], pavimentos: [], vaos: [], juntas: [], tela: [] };
  for (const [layer, el] of a) if (el) out[el].push(layer);
  return out;
}

/** Perfil + arquivo: as camadas que estão neste arquivo valem pelo que o usuário escolheu; as outras do perfil ficam. */
export function mergeLayerMap(
  saved: LayerMap,
  chosen: LayerMap,
  present: ReadonlySet<string>,
): LayerMap {
  const out = { ...chosen };
  for (const e of DRAWING_ELEMENTS) {
    const kept = saved[e].filter((n) => !present.has(n));
    out[e] = [...kept, ...chosen[e]];
  }
  return out;
}

export interface LayoutOptions {
  unit: DrawingUnit;
  /** Origem no desenho, na unidade escolhida; null = canto inferior esquerdo do contorno. */
  originX: number | null;
  originY: number | null;
}

export interface LayoutShape {
  nome: string;
  poligono: Array<{ xMm: number; yMm: number }>;
}

export interface LayoutReport {
  contorno: number;
  linhasDePiso: number;
  vaos: number;
  juntas: number;
  zonasTela: number;
  /** Formas recusadas: não fechadas, sem área, fora da fachada ou com vértices demais. */
  recusadas: number;
  /** Linhas de piso e juntas fora da fachada ou na borda (ignoradas). */
  foraDaFachada: number;
}

export type LayoutOk = {
  ok: true;
  larguraMm: number;
  alturaMm: number;
  pavimentos: Array<{ cotaMm: number; alturaMm: number }>;
  vaos: LayoutShape[];
  juntasMm: number[];
  zonasTela: LayoutShape[];
  report: LayoutReport;
  warnings: string[];
};

export type Layout = LayoutOk | { ok: false; error: string };

/** Tolerância geométrica (mm) para "horizontal" e "vertical", e para juntar posições vizinhas. Não é norma. */
const SLOPE_TOL_MM = 1;
const CLUSTER_MM = 10;

interface Frame {
  ox: number;
  oy: number;
  k: number;
}

const toMm = (f: Frame, p: DrawingPoint) => ({
  xMm: r3((p.x - f.ox) * f.k),
  yMm: r3((p.y - f.oy) * f.k),
});

/** Arestas de uma forma em mm (inclui a de fechamento quando a forma é fechada). */
function edges(f: Frame, s: DrawingShape) {
  const pts = s.points.map((p) => toMm(f, p));
  const out: Array<[(typeof pts)[number], (typeof pts)[number]]> = [];
  for (let i = 0; i + 1 < pts.length; i++) out.push([pts[i]!, pts[i + 1]!]);
  if (s.closed && pts.length > 2) out.push([pts.at(-1)!, pts[0]!]);
  return out;
}

/** Valores ordenados e juntados quando a distância é menor que `CLUSTER_MM` (média de cada grupo). */
function cluster(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const v of sorted) {
    const last = groups.at(-1);
    if (last && v - last[last.length - 1]! < CLUSTER_MM) last.push(v);
    else groups.push([v]);
  }
  return groups.map((g) => r3(g.reduce((a, b) => a + b, 0) / g.length));
}

function bounds(shapes: DrawingShape[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of shapes) {
    for (const p of s.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  }
  return { minX, minY, maxX, maxY };
}

function byElement(d: Drawing, map: LayerMap) {
  const out: Record<DrawingElement, DrawingShape[]> = {
    contorno: [],
    pavimentos: [],
    vaos: [],
    juntas: [],
    tela: [],
  };
  for (const s of d.shapes) {
    const e = elementOfLayer(map, s.layer);
    if (e) out[e].push(s);
  }
  return out;
}

/** Linhas de piso: cotas (mm) das arestas horizontais, entre a base e o topo da fachada. */
function floorLevels(f: Frame, shapes: DrawingShape[], height: number) {
  const levels: number[] = [];
  let outside = 0;
  for (const s of shapes) {
    for (const [a, b] of edges(f, s)) {
      if (Math.abs(a.yMm - b.yMm) > SLOPE_TOL_MM || Math.abs(a.xMm - b.xMm) <= SLOPE_TOL_MM)
        continue;
      const y = (a.yMm + b.yMm) / 2;
      if (y < -CLUSTER_MM || y > height + CLUSTER_MM) outside++;
      else levels.push(y);
    }
  }
  const inner = cluster(levels).filter((y) => y > CLUSTER_MM && y < height - CLUSTER_MM);
  return { inner, outside };
}

/** Juntas verticais: posições x (mm) das arestas verticais, entre as bordas da fachada. */
function jointPositions(f: Frame, shapes: DrawingShape[], width: number) {
  const xs: number[] = [];
  for (const s of shapes) {
    for (const [a, b] of edges(f, s)) {
      if (Math.abs(a.xMm - b.xMm) > SLOPE_TOL_MM || Math.abs(a.yMm - b.yMm) <= SLOPE_TOL_MM)
        continue;
      xs.push((a.xMm + b.xMm) / 2);
    }
  }
  const all = cluster(xs);
  const inner = all.filter((x) => x > CLUSTER_MM && x < width - CLUSTER_MM);
  return { inner, outside: all.length - inner.length };
}

/** Polígonos de uma lista de formas fechadas, com a contagem do que foi recusado. */
function polygons(f: Frame, shapes: DrawingShape[], width: number, height: number, label: string) {
  const out: LayoutShape[] = [];
  let refused = 0;
  for (const s of shapes) {
    let pts = s.points.map((p) => toMm(f, p));
    const first = pts[0];
    const last = pts.at(-1);
    const closed =
      s.closed ||
      (!!first &&
        !!last &&
        pts.length > 3 &&
        Math.abs(first.xMm - last.xMm) <= SLOPE_TOL_MM &&
        Math.abs(first.yMm - last.yMm) <= SLOPE_TOL_MM);
    if (!closed) {
      refused++;
      continue;
    }
    if (pts.length > 1 && pts[0]!.xMm === pts.at(-1)!.xMm && pts[0]!.yMm === pts.at(-1)!.yMm) {
      pts = pts.slice(0, -1);
    }
    const inside = pts.every(
      (p) =>
        p.xMm >= -SLOPE_TOL_MM &&
        p.xMm <= width + SLOPE_TOL_MM &&
        p.yMm >= -SLOPE_TOL_MM &&
        p.yMm <= height + SLOPE_TOL_MM,
    );
    const clamped = pts.map((p) => ({
      xMm: Math.min(width, Math.max(0, p.xMm)),
      yMm: Math.min(height, Math.max(0, p.yMm)),
    }));
    if (pts.length < 3 || pts.length > LIMITS.vertices || !inside || polygonAreaMm2(clamped) <= 0) {
      refused++;
      continue;
    }
    out.push({ nome: `${label} ${out.length + 1}`, poligono: clamped });
  }
  return { out, refused };
}

const failure = (error: string): Layout => ({ ok: false, error });

function frameOf(shapes: DrawingShape[], o: LayoutOptions) {
  const b = bounds(shapes);
  const frame: Frame = { ox: o.originX ?? b.minX, oy: o.originY ?? b.minY, k: UNIT_MM[o.unit] };
  const width = r3((b.maxX - frame.ox) * frame.k);
  const height = r3((b.maxY - frame.oy) * frame.k);
  return { frame, width, height };
}

/**
 * Elevação interpretada: largura e altura vêm do contorno; pavimentos são os trechos entre as linhas
 * de piso (e a base e o topo); vãos e zonas de tela são polígonos fechados; juntas, posições x.
 */
export function interpretDrawing(d: Drawing, map: LayerMap, o: LayoutOptions): Layout {
  const el = byElement(d, map);
  if (el.contorno.length === 0) {
    return failure('Mapeie ao menos uma camada ao contorno da fachada.');
  }
  const { frame, width, height } = frameOf(el.contorno, o);
  if (!(width > 0) || !(height > 0)) {
    return failure('O contorno não tem largura e altura positivas a partir da origem escolhida.');
  }
  if (width > MAX_COORD_MM || height > MAX_COORD_MM) {
    return failure('O contorno passa de 1.000 m: confira a unidade do desenho.');
  }
  const levels = floorLevels(frame, el.pavimentos, height);
  const bounds1 = [0, ...levels.inner, height];
  if (bounds1.length - 1 > LIMITS.pavimentos) {
    return failure(`O desenho tem mais de ${LIMITS.pavimentos} pavimentos.`);
  }
  const pavimentos = bounds1.slice(1).map((top, i) => ({
    cotaMm: bounds1[i]!,
    alturaMm: r3(top - bounds1[i]!),
  }));
  const vaos = polygons(frame, el.vaos, width, height, 'Vão');
  const zonas = polygons(frame, el.tela, width, height, 'Zona de tela');
  const juntas = jointPositions(frame, el.juntas, width);
  if (vaos.out.length > LIMITS.vaos || zonas.out.length > LIMITS.zonasTela) {
    return failure('O desenho tem vãos ou zonas de tela demais.');
  }
  if (juntas.inner.length > LIMITS.juntas) return failure('O desenho tem juntas demais.');
  const report: LayoutReport = {
    contorno: el.contorno.length,
    linhasDePiso: levels.inner.length,
    vaos: vaos.out.length,
    juntas: juntas.inner.length,
    zonasTela: zonas.out.length,
    recusadas: vaos.refused + zonas.refused,
    foraDaFachada: levels.outside + juntas.outside,
  };
  return {
    ok: true,
    larguraMm: width,
    alturaMm: height,
    pavimentos,
    vaos: vaos.out,
    juntasMm: juntas.inner,
    zonasTela: zonas.out,
    report,
    warnings: layoutWarnings(d, report, el.pavimentos.length > 0),
  };
}

function layoutWarnings(d: Drawing, r: LayoutReport, hasFloorLayer: boolean): string[] {
  const out: string[] = [];
  if (!hasFloorLayer || r.linhasDePiso === 0) {
    out.push('Nenhuma linha de piso foi encontrada: a fachada ficou com um único pavimento.');
  }
  if (r.recusadas > 0) {
    out.push(
      `${r.recusadas} forma(s) de vão ou de tela foram recusadas (abertas, sem área, fora da fachada ou com vértices demais).`,
    );
  }
  if (d.approximatedArcs > 0) {
    out.push(`${d.approximatedArcs} polilinha(s) com arco foram aproximadas por retas.`);
  }
  if (d.ignoredEntities > 0) {
    out.push(`${d.ignoredEntities} entidade(s) do desenho não são lidas (arcos, textos, blocos…).`);
  }
  return out;
}
