/**
 * Regiões de um desenho (ADR 0025): um DXF de obra costuma trazer várias fachadas e variações lado a
 * lado no mesmo espaço de modelo. Aqui o desenho é agrupado em blocos separados por vazio, para o
 * usuário escolher uma fachada por vez. Puro; os números vêm só do desenho lido.
 */
import type { Drawing, DrawingShape } from './drawing';

export interface DrawingRegion {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  /** Formas do desenho dentro da região. */
  count: number;
}

export interface RegionOptions {
  /** Vazio mínimo que separa dois blocos, como fração do maior lado do desenho. */
  gapFraction?: number;
  /** Lado da grade de ocupação (células). */
  grid?: number;
  /** Blocos com menos formas que isto (carimbos, legendas soltas) não são sugeridos. */
  minShapes?: number;
  maxRegions?: number;
}

/** Teto de passos de marcação na grade: o arquivo é não confiável e o tempo, limitado. */
const MAX_MARK_STEPS = 20_000_000;

interface Bounds {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

export function drawingBounds(shapes: readonly DrawingShape[]): Bounds | null {
  let b: Bounds | null = null;
  for (const s of shapes) {
    for (const p of s.points) {
      b ??= { xMin: p.x, yMin: p.y, xMax: p.x, yMax: p.y };
      if (p.x < b.xMin) b.xMin = p.x;
      if (p.x > b.xMax) b.xMax = p.x;
      if (p.y < b.yMin) b.yMin = p.y;
      if (p.y > b.yMax) b.yMax = p.y;
    }
  }
  return b;
}

/** Centro do retângulo envolvente de uma forma. */
function centerOf(s: DrawingShape): { x: number; y: number } | null {
  const b = drawingBounds([s]);
  return b ? { x: (b.xMin + b.xMax) / 2, y: (b.yMin + b.yMax) / 2 } : null;
}

/** Formas cujo centro cai dentro da região (bordas incluídas). */
export function drawingInRegion(d: Drawing, r: Omit<DrawingRegion, 'count'>): Drawing {
  const shapes = d.shapes.filter((s) => {
    const c = centerOf(s);
    return c !== null && c.x >= r.xMin && c.x <= r.xMax && c.y >= r.yMin && c.y <= r.yMax;
  });
  return { ...d, shapes };
}

interface Grid {
  w: number;
  h: number;
  cell: number;
  b: Bounds;
}

const cellOf = (g: Grid, x: number, y: number) => ({
  cx: Math.min(g.w - 1, Math.floor((x - g.b.xMin) / g.cell)),
  cy: Math.min(g.h - 1, Math.floor((y - g.b.yMin) / g.cell)),
});

/** Marca na grade as células que cada segmento atravessa. */
function mark(g: Grid, shapes: readonly DrawingShape[]): Uint8Array {
  const occ = new Uint8Array(g.w * g.h);
  let steps = 0;
  for (const s of shapes) {
    const pts = s.closed ? [...s.points, s.points[0]!] : s.points;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const c = pts[i + 1] ?? a;
      const n = Math.max(1, Math.ceil((Math.hypot(c.x - a.x, c.y - a.y) / g.cell) * 2));
      steps += n;
      if (steps > MAX_MARK_STEPS) return occ;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const { cx, cy } = cellOf(g, a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t);
        occ[cy * g.w + cx] = 1;
      }
    }
  }
  return occ;
}

/** Dilata a ocupação em `r` células nas duas direções (janela deslizante, tempo linear). */
function dilate(occ: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const pass = (src: Uint8Array, along: number, across: number, stride: number, step: number) => {
    const out = new Uint8Array(src.length);
    for (let line = 0; line < across; line++) {
      const base = line * stride;
      let last = -Infinity;
      const near = new Int32Array(along).fill(0);
      for (let i = 0; i < along; i++) {
        if (src[base + i * step]) last = i;
        if (i - last <= r) near[i] = 1;
      }
      last = Infinity;
      for (let i = along - 1; i >= 0; i--) {
        if (src[base + i * step]) last = i;
        if (last - i <= r) near[i] = 1;
        out[base + i * step] = near[i]!;
      }
    }
    return out;
  };
  return pass(pass(occ, w, h, w, 1), h, w, 1, w);
}

/** Rotula as componentes conexas (4 vizinhos) das células ocupadas; 0 = vazio. */
function label(occ: Uint8Array, w: number, h: number): { ids: Int32Array; n: number } {
  const ids = new Int32Array(w * h);
  let n = 0;
  const stack: number[] = [];
  for (let start = 0; start < occ.length; start++) {
    if (!occ[start] || ids[start]) continue;
    n++;
    ids[start] = n;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % w;
      const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of next) {
        if (j >= 0 && j < occ.length && occ[j] && !ids[j]) {
          ids[j] = n;
          stack.push(j);
        }
      }
    }
  }
  return { ids, n };
}

/**
 * Blocos do desenho separados por vazio, do maior para o menor. Um desenho de uma fachada só devolve
 * uma região (ou nenhuma, se estiver vazio).
 */
export function suggestRegions(d: Drawing, opts: RegionOptions = {}): DrawingRegion[] {
  const { gapFraction = 0.015, grid = 500, minShapes = 8, maxRegions = 8 } = opts;
  const b = drawingBounds(d.shapes);
  if (!b) return [];
  const extent = Math.max(b.xMax - b.xMin, b.yMax - b.yMin);
  if (extent <= 0) return [];
  const cell = extent / grid;
  const g: Grid = {
    w: Math.floor((b.xMax - b.xMin) / cell) + 1,
    h: Math.floor((b.yMax - b.yMin) / cell) + 1,
    cell,
    b,
  };
  const occ = dilate(
    mark(g, d.shapes),
    g.w,
    g.h,
    Math.max(1, Math.round((gapFraction * extent) / cell / 2)),
  );
  const { ids, n } = label(occ, g.w, g.h);
  const acc: DrawingRegion[] = Array.from({ length: n }, () => ({
    xMin: Infinity,
    yMin: Infinity,
    xMax: -Infinity,
    yMax: -Infinity,
    count: 0,
  }));
  for (const s of d.shapes) {
    const first = s.points[0];
    if (!first) continue;
    const { cx, cy } = cellOf(g, first.x, first.y);
    const r = acc[ids[cy * g.w + cx]! - 1];
    const sb = drawingBounds([s])!;
    if (!r) continue;
    r.count++;
    r.xMin = Math.min(r.xMin, sb.xMin);
    r.yMin = Math.min(r.yMin, sb.yMin);
    r.xMax = Math.max(r.xMax, sb.xMax);
    r.yMax = Math.max(r.yMax, sb.yMax);
  }
  return acc
    .filter((r) => r.count >= minShapes || n === 1)
    .sort((a, c) => c.count - a.count)
    .slice(0, maxRegions);
}
