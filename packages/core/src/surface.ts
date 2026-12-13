/**
 * Superfície de controle (PROMPT-APP §4.3, ADR 0006): o levantamento interpolado sobre a fachada.
 * Malha não uniforme (passo do perfil + arames + pavimentos + faixa de estrutura), de modo que cada
 * célula cabe num só pavimento e numa só base. Interpolação bilinear entre os arames e os
 * pavimentos, sem extrapolar além dos arames das bordas. Lógica pura; medidas em mm.
 */
import { round3 as r3 } from './units';
import {
  facadeHeightMm,
  type Facade,
  type Floor,
  type MeasurementPoint,
  type Opening,
} from './model';
import {
  applicablePoints,
  appliesTo,
  isLegacy,
  LEGACY_STRUCTURE_ID,
  pointHeightMm,
  zoneEdgesMm,
} from './measurement-points';
import { thicknessParamsOf, type Profile } from './profile';
import { sortedFloors, sortedWires, startOffsetMm } from './project';
import { layerParamsOf, type LayerParams } from './layers';
import { classifyThickness } from './thickness';

/** Teto de células quando o perfil não define um: protege o navegador, não é parâmetro técnico. */
export const DEFAULT_CELL_CAP = 2_000_000;

/** Teto de células de todas as fachadas juntas (o cálculo roda no navegador, de uma vez). */
export const PROJECT_CELL_CAP = 8_000_000;

/** Teto de células por fachada: o do projeto dividido pelas fachadas. Mapa e quantitativos usam o mesmo. */
export const facadeCellCap = (facadeCount: number) =>
  Math.max(10_000, Math.floor(PROJECT_CELL_CAP / Math.max(1, facadeCount)));

export const KIND = { noData: 0, opening: 1, cut: 2, single: 3, mesh: 4, out: 5 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];

const KIND_OF_CLASS = {
  cut: KIND.cut,
  'single-layer': KIND.single,
  'layers-with-mesh': KIND.mesh,
  'out-of-range': KIND.out,
} as const;

export interface Surface {
  facadeId: string;
  widthMm: number;
  heightMm: number;
  /** Limites das colunas (nx + 1) e das linhas (ny + 1), em mm, crescentes; ys vazio sem pavimentos. */
  xs: Float64Array;
  ys: Float64Array;
  /** Espessura no centro da célula (NaN sem dado ou vão), linha a linha de baixo para cima. */
  t: Float64Array;
  kind: Uint8Array;
  /** Pavimento (índice em `floors`) de cada linha; -1 fora de pavimento. */
  rowFloor: Int32Array;
  /** Ponto de medição (índice em `pointIds`) de cada linha; `NO_POINT` sem ponto aplicável. */
  rowBase: Uint8Array;
  /** Ids dos pontos de medição da fachada, na ordem usada por `rowBase`. */
  pointIds: string[];
  floors: Floor[];
  startMm: number;
  layers: LayerParams;
  /** Passo pedido pelo perfil e passo usado (maior quando o teto de células obrigou). */
  resolutionMm: number;
  effectiveResolutionMm: number;
  /** Do primeiro ao último arame: a superfície só existe entre eles (null com menos de 2 arames). */
  dataRangeMm: [number, number] | null;
  /** Há medidas de estrutura, mas o perfil não define a faixa de estrutura: elas não entram no mapa. */
  ignoredStructure: boolean;
}

/** Valor de `rowBase` quando nenhum ponto de medição se aplica à linha. */
export const NO_POINT = 255;

export const columns = (s: Pick<Surface, 'xs'>) => Math.max(0, s.xs.length - 1);
export const rows = (s: Pick<Surface, 'ys'>) => Math.max(0, s.ys.length - 1);
/** Área (mm²) da célula na linha `r`, coluna `c`. */
export const cellArea = (s: Pick<Surface, 'xs' | 'ys'>, r: number, c: number) =>
  (s.xs[c + 1]! - s.xs[c]!) * (s.ys[r + 1]! - s.ys[r]!);

/** Maior índice i com a[i] <= v, limitado a [0, a.length - 2]. */
export function findCell(a: Float64Array, v: number): number {
  let lo = 0;
  let hi = a.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (a[mid]! <= v) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Cortes de um eixo: múltiplos de `step` e os extras, sem repetição, ordenados. */
function breakpoints(step: number, max: number, extra: number[]): Float64Array {
  const out: number[] = [0, max];
  for (let v = step; v < max; v += step) out.push(r3(v));
  for (const e of extra) if (e > 0 && e < max) out.push(r3(e));
  out.sort((x, y) => x - y);
  const unique = out.filter((v, i) => i === 0 || v !== out[i - 1]);
  return Float64Array.from(unique);
}

interface Geometry {
  floors: Floor[];
  band: number;
  points: MeasurementPoint[];
  width: number;
  height: number;
  xExtra: number[];
  yExtra: number[];
}

/** Sinal de erro: o projeto passa do orçamento de cálculo (ex.: vãos demais sobre a malha). */
export class SurfaceBudgetError extends Error {
  constructor() {
    super('O projeto é complexo demais para calcular o mapa.');
    this.name = 'SurfaceBudgetError';
  }
}

/** Piso do passo da malha, em mm: abaixo disso o perfil só pede custo, não precisão (limite de sanidade). */
export const MIN_STEP_MM = 1;

/**
 * Eixos pelo passo pedido. O passo engrossa ANTES de construir qualquer eixo, por contagem, até a
 * malha caber no teto de células: nunca se aloca um eixo grande para depois descartá-lo.
 */
function buildAxes(g: Geometry, resolution: number, cap: number) {
  const count = (len: number, step: number, extras: number) => Math.ceil(len / step) + extras + 1;
  let step = Math.max(resolution, MIN_STEP_MM);
  const cells = (st: number) =>
    count(g.width, st, g.xExtra.length) * (g.height > 0 ? count(g.height, st, g.yExtra.length) : 0);
  while (cells(step) > cap && step < Math.max(g.width, g.height)) step *= 1.25;
  const xs = breakpoints(step, g.width, g.xExtra);
  const ys = g.height > 0 ? breakpoints(step, g.height, g.yExtra) : new Float64Array(0);
  return { xs, ys, step };
}

/** Matriz de espessuras `t` nos arames × pavimentos de uma base (NaN = sem medida). */
function nodeMatrix(f: Facade, floors: Floor[], wires: Facade['arames'], base: string, d0: number) {
  const m = new Float64Array(floors.length * wires.length).fill(Number.NaN);
  const wireIdx = new Map(wires.map((w, j) => [w.id, j]));
  const floorIdx = new Map(floors.map((p, k) => [p.id, k]));
  for (const pt of f.pontos) {
    if (pt.base !== base || pt.medidaMm === null) continue;
    const j = wireIdx.get(pt.arameId);
    const k = floorIdx.get(pt.pavimentoId);
    if (j !== undefined && k !== undefined) m[k * wires.length + j] = pt.medidaMm - d0;
  }
  return m;
}

/** Nós de um ponto de medição: pavimento (índice) e altura, só onde o ponto se aplica. */
function nodeHeights(floors: Floor[], pm: MeasurementPoint, band: number) {
  const out: Array<{ k: number; y: number }> = [];
  floors.forEach((p, k) => {
    if (appliesTo(p, pm)) out.push({ k, y: pointHeightMm(p, pm, band) });
  });
  return out;
}

/** Ponto de medição que manda numa linha do pavimento (índice em `points`) ou -1. */
function rowPoint(points: MeasurementPoint[], floor: Floor, cy: number, band: number): number {
  if (isLegacy(points)) {
    // Legado (ADR 0006): faixa de estrutura embaixo, alvenaria acima; sem o ponto, sem dado.
    const wanted = band > 0 && cy < floor.cotaMm + band ? LEGACY_STRUCTURE_ID : 'alvenaria';
    return points.findIndex((p) => p.id === wanted);
  }
  const list = applicablePoints(points, floor);
  if (list.length === 0) return -1;
  const edges = zoneEdgesMm(floor, points);
  let zone = 0;
  while (zone < edges.length && cy >= edges[zone]!) zone++;
  return points.indexOf(list[zone]!);
}

interface RowInfo {
  floor: number;
  /** Índice do ponto de medição (-1 sem ponto aplicável). */
  point: number;
  /** Linhas de nós acima e abaixo da linha e a fração entre elas. */
  k0: number;
  k1: number;
  fy: number;
}

function rowInfos(
  ys: Float64Array,
  floors: Floor[],
  points: MeasurementPoint[],
  band: number,
): RowInfo[] {
  const n = Math.max(0, ys.length - 1);
  const nodes = points.map((pm) => nodeHeights(floors, pm, band));
  const out: RowInfo[] = [];
  let fi = 0;
  for (let r = 0; r < n; r++) {
    const cy = (ys[r]! + ys[r + 1]!) / 2;
    while (fi < floors.length && floors[fi]!.cotaMm + floors[fi]!.alturaMm <= cy) fi++;
    const inside = fi < floors.length && floors[fi]!.cotaMm <= cy;
    const floor = inside ? fi : -1;
    const point = inside ? rowPoint(points, floors[fi]!, cy, band) : -1;
    const y = point >= 0 ? nodes[point]! : [];
    if (y.length === 0) {
      out.push({ floor, point: -1, k0: 0, k1: 0, fy: 0 });
      continue;
    }
    let a = -1;
    while (a + 1 < y.length && y[a + 1]!.y <= cy) a++;
    if (a < 0) out.push({ floor, point, k0: y[0]!.k, k1: y[0]!.k, fy: 0 });
    else if (a + 1 >= y.length) out.push({ floor, point, k0: y[a]!.k, k1: y[a]!.k, fy: 0 });
    else {
      const gap = y[a + 1]!.y - y[a]!.y;
      const fy = gap > 0 ? (cy - y[a]!.y) / gap : 0;
      out.push({ floor, point, k0: y[a]!.k, k1: y[a + 1]!.k, fy });
    }
  }
  return out;
}

/** Cruzamentos do polígono com a reta horizontal y, ordenados (regra par-ímpar, meio-aberta em y). */
function crossings(poly: Opening['poligono'], y: number): number[] {
  const out: number[] = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.yMm > y !== b.yMm > y)
      out.push(((b.xMm - a.xMm) * (y - a.yMm)) / (b.yMm - a.yMm) + a.xMm);
  }
  return out.sort((p, q) => p - q);
}

/** Orçamento de trabalho dos polígonos por célula da malha (cruzamentos e células marcadas). */
const POLYGON_WORK_PER_CELL = 64;

/**
 * Visita as células cujo centro está dentro de cada polígono, por varredura de linhas: por linha da
 * malha, os cruzamentos dão os intervalos de x. Estoura `SurfaceBudgetError` se o trabalho passar do
 * orçamento (arquivo hostil com milhares de polígonos grandes e muitos vértices).
 */
export function forEachCellInPolygons(
  s: Pick<Surface, 'xs' | 'ys'>,
  polygons: ReadonlyArray<Opening['poligono']>,
  visit: (index: number) => void,
) {
  const nx = columns(s);
  let budget = POLYGON_WORK_PER_CELL * nx * rows(s) + 1_000_000;
  const center = (c: number) => (s.xs[c]! + s.xs[c + 1]!) / 2;
  for (const poly of polygons) {
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const p of poly) {
      y0 = Math.min(y0, p.yMm);
      y1 = Math.max(y1, p.yMm);
    }
    for (let r = findCell(s.ys, y0); r < rows(s) && s.ys[r]! < y1; r++) {
      budget -= poly.length;
      if (budget < 0) throw new SurfaceBudgetError();
      const xsC = crossings(poly, (s.ys[r]! + s.ys[r + 1]!) / 2);
      for (let k = 0; k + 1 < xsC.length; k += 2) {
        let c = findCell(s.xs, xsC[k]!);
        while (c < nx && center(c) < xsC[k]!) c++;
        for (; c < nx && center(c) < xsC[k + 1]!; c++) {
          if (--budget < 0) throw new SurfaceBudgetError();
          visit(r * nx + c);
        }
      }
    }
  }
}

/** Marca como vão as células dentro dos polígonos dos vãos. */
function markOpenings(s: Surface, openings: Opening[]) {
  forEachCellInPolygons(
    s,
    openings.map((o) => o.poligono),
    (i) => {
      s.kind[i] = KIND.opening;
      s.t[i] = Number.NaN;
    },
  );
}

/** Coluna da malha: intervalo entre dois arames (-1 fora deles) e a fração dentro do intervalo. */
function columnInterpolation(xs: Float64Array, wires: Facade['arames']) {
  const nx = Math.max(0, xs.length - 1);
  const nw = wires.length;
  const wxs = Float64Array.from(wires.map((w) => w.xMm));
  const j = new Int32Array(nx).fill(-1);
  const fx = new Float64Array(nx);
  for (let c = 0; nw >= 2 && c < nx; c++) {
    const cx = (xs[c]! + xs[c + 1]!) / 2;
    if (cx < wxs[0]! || cx > wxs[nw - 1]!) continue;
    const k = Math.min(findCell(wxs, cx), nw - 2);
    j[c] = k;
    fx[c] = (cx - wxs[k]!) / (wxs[k + 1]! - wxs[k]!);
  }
  return { j, fx };
}

/** Bilinear de uma célula entre os quatro nós vizinhos; NaN se algum nó não tem medida. */
function bilinear(m: Float64Array, nw: number, row: RowInfo, j: number, fx: number): number {
  const a = row.k0 * nw + j;
  const b = row.k1 * nw + j;
  const low = m[a]! * (1 - fx) + m[a + 1]! * fx;
  const high = m[b]! * (1 - fx) + m[b + 1]! * fx;
  return low * (1 - row.fy) + high * row.fy;
}

/** Superfície vazia (sem espessuras) com a malha e os atributos da fachada. */
function emptySurface(f: Facade, profile: Profile, cellCap: number | undefined): Surface {
  const floors = sortedFloors(f);
  const wires = sortedWires(f);
  const height = facadeHeightMm(f);
  const band = profile.levantamento.faixaEstruturaMm ?? 0;
  const geo: Geometry = {
    floors,
    band,
    width: f.larguraMm,
    height,
    xExtra: wires.map((w) => w.xMm),
    points: f.pontosMedicao,
    yExtra: floors.flatMap((p) => [
      p.cotaMm,
      p.cotaMm + p.alturaMm,
      ...(isLegacy(f.pontosMedicao) ? [p.cotaMm + band] : zoneEdgesMm(p, f.pontosMedicao)),
    ]),
  };
  const cap = Math.min(cellCap ?? Infinity, profile.calculo.tetoCelulas ?? DEFAULT_CELL_CAP);
  const { xs, ys, step } = buildAxes(geo, profile.calculo.resolucaoMm, cap);
  const cells = (xs.length - 1) * Math.max(0, ys.length - 1);
  return {
    facadeId: f.id,
    widthMm: f.larguraMm,
    heightMm: height,
    xs,
    ys,
    t: new Float64Array(cells).fill(Number.NaN),
    kind: new Uint8Array(cells),
    rowFloor: new Int32Array(Math.max(0, ys.length - 1)),
    rowBase: new Uint8Array(Math.max(0, ys.length - 1)).fill(NO_POINT),
    pointIds: f.pontosMedicao.map((p) => p.id),
    floors,
    startMm: startOffsetMm(f, profile),
    layers: layerParamsOf(profile),
    resolutionMm: profile.calculo.resolucaoMm,
    effectiveResolutionMm: step,
    dataRangeMm: wires.length >= 2 ? [wires[0]!.xMm, wires.at(-1)!.xMm] : null,
    ignoredStructure:
      band === 0 &&
      isLegacy(f.pontosMedicao) &&
      f.pontos.some((p) => p.base === LEGACY_STRUCTURE_ID && p.medidaMm !== null),
  };
}

/** Superfície de controle de uma fachada, com a classificação de cada célula pelo perfil. */
export function buildSurface(f: Facade, profile: Profile, cellCap?: number): Surface {
  const s = emptySurface(f, profile, cellCap);
  const wires = sortedWires(f);
  const nx = columns(s);
  const nw = wires.length;
  const nodes = f.pontosMedicao.map((pm) => nodeMatrix(f, s.floors, wires, pm.id, s.startMm));
  const band = profile.levantamento.faixaEstruturaMm ?? 0;
  const rowsInfo = rowInfos(s.ys, s.floors, f.pontosMedicao, band);
  const thicknessParams = thicknessParamsOf(profile);
  const col = columnInterpolation(s.xs, wires);
  for (let r = 0; r < rows(s); r++) {
    const info = rowsInfo[r]!;
    s.rowFloor[r] = info.floor;
    s.rowBase[r] = info.point >= 0 ? info.point : NO_POINT;
    if (info.floor < 0 || info.point < 0) continue;
    for (let c = 0; c < nx; c++) {
      if (col.j[c]! < 0) continue;
      const t = bilinear(nodes[info.point]!, nw, info, col.j[c]!, col.fx[c]!);
      if (!Number.isFinite(t)) continue;
      s.t[r * nx + c] = t;
      s.kind[r * nx + c] = KIND_OF_CLASS[classifyThickness(t, thicknessParams)];
    }
  }
  markOpenings(s, f.vaos);
  return s;
}
