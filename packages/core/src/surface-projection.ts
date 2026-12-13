/**
 * Projeção das superfícies escolhidas para uma elevação (ADR 0026): vira o mesmo `Drawing` que o DXF
 * entrega, com camadas fixas do app (nunca nomes do arquivo), então `interpretDrawing` e tudo depois
 * dele não mudam. O eixo x corre ao longo da fachada (visto de fora) e y é a cota Z do modelo.
 */
import type { Drawing, DrawingShape, LayerMap } from './drawing';
import type { ReadResult } from './project-file';
import { MAX_COORD_MM } from './units';
import {
  meshError,
  vertexAt,
  weldVertices,
  type MeshSurface,
  type SurfaceSet,
  type TriMesh,
  type Vec3,
} from './surfaces';

/** Camadas sintéticas do desenho projetado e o mapeamento que as liga aos elementos. */
export const PROJECTED_LAYERS = {
  contorno: 'contorno',
  pavimentos: 'pavimentos',
  vaos: 'vaos',
} as const;
export const PROJECTED_LAYER_MAP: LayerMap = {
  contorno: [PROJECTED_LAYERS.contorno],
  pavimentos: [PROJECTED_LAYERS.pavimentos],
  vaos: [PROJECTED_LAYERS.vaos],
  juntas: [],
  tela: [],
};

/** Sanidade geométrica: inclinação máxima da fachada em relação à vertical e abertura máxima entre planos. */
export const PROJECTION_LIMITS = { maxTiltDeg: 30, maxSpreadDeg: 30, maxFloorLines: 200 } as const;
const WELD_BASE = 1 << 26;
const NORMAL_EPSILON = 1e-6;
const rad = (deg: number) => (deg * Math.PI) / 180;

export interface ProjectionInput {
  /** Ids (de `MeshSurface.id`) das superfícies que formam a fachada. */
  contorno: readonly number[];
  /** Ids das superfícies que são vãos (planos paralelos à fachada). */
  vaos: readonly number[];
  /** Cotas Z (mm) das linhas de piso; o usuário confirma na tela. */
  pisosMm: readonly number[];
  /** Vê a fachada pelo outro lado (inverte a normal e o sentido de x). */
  invert: boolean;
}

export interface ProjectionReport {
  contorno: number;
  vaos: number;
  /** Vãos que não são um laço simples e viraram o retângulo envolvente. */
  vaosApproximated: number;
  /** Vãos descartados (não paralelos à fachada ou sem área). */
  vaosRefused: number;
  /** Diferença de profundidade (mm) entre as superfícies do contorno; é o saque (ADR 0014 e 0018). */
  depthSpreadMm: number;
}

export interface Projection {
  drawing: Drawing;
  report: ProjectionReport;
}

const fail = (error: string): ReadResult<never> => ({ ok: false, error });

const dot2 = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]!;

interface Frame {
  /** Normal horizontal unitária (já invertida, se pedido) e eixo x da elevação. */
  n: [number, number];
  u: [number, number];
}

/** Normal média do contorno, alinhada à da primeira superfície, ponderada pela área. */
function meanNormal(list: readonly MeshSurface[]): Vec3 {
  const ref = list[0]!.normal;
  const sum: Vec3 = [0, 0, 0];
  for (const s of list) {
    const sign = s.normal[0] * ref[0] + s.normal[1] * ref[1] + s.normal[2] * ref[2] < 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) sum[k] = sum[k]! + sign * s.areaMm2 * s.normal[k]!;
  }
  const l = Math.hypot(sum[0], sum[1], sum[2]);
  return l <
    NORMAL_EPSILON *
      Math.max(
        1,
        list.reduce((a, s) => a + s.areaMm2, 0),
      )
    ? [0, 0, 0]
    : [sum[0] / l, sum[1] / l, sum[2] / l];
}

function frameOf(contorno: readonly MeshSurface[], invert: boolean): ReadResult<Frame> {
  const m = meanNormal(contorno);
  const h = Math.hypot(m[0], m[1]);
  if (h < Math.cos(rad(PROJECTION_LIMITS.maxTiltDeg))) {
    return fail('As superfícies escolhidas não formam uma fachada vertical.');
  }
  const cosSpread = Math.cos(rad(PROJECTION_LIMITS.maxSpreadDeg));
  for (const s of contorno) {
    if (Math.abs(s.normal[0] * m[0] + s.normal[1] * m[1] + s.normal[2] * m[2]) < cosSpread) {
      return fail(
        'As superfícies escolhidas não são paralelas: trate cada plano como uma fachada.',
      );
    }
  }
  const sign = invert ? -1 : 1;
  const n: [number, number] = [(sign * m[0]) / h, (sign * m[1]) / h];
  return { ok: true, value: { n, u: [-n[1], n[0]] } };
}

type Pt = { x: number; y: number };
const project = (f: Frame, p: Vec3): Pt => ({ x: dot2(p, f.u), y: p[2] });

function boxOf(points: readonly Pt[]) {
  // Laço acumulador: `Math.min(...pontos)` estoura a pilha com centenas de milhares de pontos.
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const p of points) {
    if (p.x < box.x0) box.x0 = p.x;
    if (p.x > box.x1) box.x1 = p.x;
    if (p.y < box.y0) box.y0 = p.y;
    if (p.y > box.y1) box.y1 = p.y;
  }
  return box;
}

function surfacePoints(mesh: TriMesh, f: Frame, s: MeshSurface): Pt[] {
  const out: Pt[] = [];
  for (const t of s.triangles) {
    for (let k = 0; k < 3; k++) out.push(project(f, vertexAt(mesh, mesh.triangles[3 * t + k]!)));
  }
  return out;
}

/** Laço único formado pelas arestas de contorno da superfície (ids soldados), ou null (buracos, ramificações). */
function outlineLoop(mesh: TriMesh, w: Uint32Array, s: MeshSurface): number[] | null {
  const count = new Map<number, number>();
  for (const t of s.triangles) {
    const v = [0, 1, 2].map((k) => w[mesh.triangles[3 * t + k]!]!);
    for (let k = 0; k < 3; k++) {
      const a = v[k]!;
      const b = v[(k + 1) % 3]!;
      const key = Math.min(a, b) * WELD_BASE + Math.max(a, b);
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  }
  const adj = new Map<number, number[]>();
  for (const [key, n] of count) {
    if (n !== 1) continue;
    const a = Math.floor(key / WELD_BASE);
    const b = key % WELD_BASE;
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  }
  if (adj.size < 3 || [...adj.values()].some((l) => l.length !== 2)) return null;
  const start = adj.keys().next().value as number;
  const loop: number[] = [];
  let prev = -1;
  let cur = start;
  do {
    loop.push(cur);
    const [a, b] = adj.get(cur)!;
    const next = a !== prev ? a! : b!;
    prev = cur;
    cur = next;
    if (loop.length > adj.size) return null;
  } while (cur !== start);
  return loop.length === adj.size ? loop : null;
}

function rectangle(b: ReturnType<typeof boxOf>): Pt[] {
  return [
    { x: b.x0, y: b.y0 },
    { x: b.x1, y: b.y0 },
    { x: b.x1, y: b.y1 },
    { x: b.x0, y: b.y1 },
  ];
}

const inRange = (p: Pt) =>
  Number.isFinite(p.x) &&
  Number.isFinite(p.y) &&
  Math.abs(p.x) <= MAX_COORD_MM &&
  Math.abs(p.y) <= MAX_COORD_MM;

function pick(set: SurfaceSet, ids: readonly number[]): MeshSurface[] | null {
  const out: MeshSurface[] = [];
  for (const id of new Set(ids)) {
    const s = set.surfaces[id];
    if (!s) return null;
    out.push(s);
  }
  return out;
}

/** Profundidade média de uma superfície ao longo da normal da fachada. */
function depthOf(mesh: TriMesh, f: Frame, s: MeshSurface): number {
  let sum = 0;
  for (const t of s.triangles) sum += dot2(vertexAt(mesh, mesh.triangles[3 * t]!), f.n);
  return sum / s.triangles.length;
}

/** Diferença de profundidade (mm) entre as superfícies do contorno, por laço (sem spread). */
function depthSpread(mesh: TriMesh, f: Frame, list: readonly MeshSurface[]): number {
  let deepest = -Infinity;
  let shallowest = Infinity;
  for (const s of list) {
    const d = depthOf(mesh, f, s);
    if (d > deepest) deepest = d;
    if (d < shallowest) shallowest = d;
  }
  return deepest - shallowest;
}

function projectChecked(
  mesh: TriMesh,
  set: SurfaceSet,
  input: ProjectionInput,
  weld?: Uint32Array,
): ReadResult<Projection> {
  const contorno = pick(set, input.contorno);
  const vaos = pick(set, input.vaos);
  if (!contorno || !vaos) return fail('Superfície escolhida não existe na lista.');
  if (contorno.length === 0)
    return fail('Escolha ao menos uma superfície para o contorno da fachada.');
  const framed = frameOf(contorno, input.invert);
  if (!framed.ok) return framed;
  const f = framed.value;
  const w = weld ?? weldOf(mesh);
  const rep: number[] = [];
  w.forEach((id, i) => (rep[id] ??= i));
  const shapes: DrawingShape[] = [];
  for (const s of contorno) {
    const pts = surfacePoints(mesh, f, s);
    shapes.push({ layer: PROJECTED_LAYERS.contorno, closed: true, points: rectangle(boxOf(pts)) });
  }
  let approximated = 0;
  let refused = 0;
  const cosSpread = Math.cos(rad(PROJECTION_LIMITS.maxSpreadDeg));
  for (const s of vaos) {
    const parallel = Math.abs(dot2(s.normal, f.n)) >= cosSpread && Math.abs(s.normal[2]) < 0.5;
    const pts = surfacePoints(mesh, f, s);
    const b = boxOf(pts);
    if (!parallel || !(b.x1 > b.x0) || !(b.y1 > b.y0)) {
      refused++;
      continue;
    }
    const loop = outlineLoop(mesh, w, s);
    if (!loop) approximated++;
    const points = loop ? loop.map((id) => project(f, vertexAt(mesh, rep[id]!))) : rectangle(b);
    shapes.push({ layer: PROJECTED_LAYERS.vaos, closed: true, points });
  }
  if (!shapes.every((s) => s.points.every(inRange)))
    return fail('A projeção gerou uma coordenada inválida.');
  const drawing = addFloorLines(
    { shapes, ignoredEntities: 0, approximatedArcs: 0, suggestedUnit: 'mm' },
    input.pisosMm,
  );
  if (!drawing.ok) return drawing;
  return {
    ok: true,
    value: {
      drawing: drawing.value,
      report: {
        contorno: contorno.length,
        vaos: vaos.length - refused,
        vaosApproximated: approximated,
        vaosRefused: refused,
        depthSpreadMm: depthSpread(mesh, f, contorno),
      },
    },
  };
}

/** Soldagem por malha, calculada uma vez: marcar papéis e cotas não refaz o trabalho de leitura. */
const welds = new WeakMap<object, Uint32Array>();
const checked = new WeakSet<object>();
function weldOf(mesh: TriMesh): Uint32Array {
  let w = welds.get(mesh);
  if (!w) {
    w = weldVertices(mesh);
    welds.set(mesh, w);
  }
  return w;
}

/**
 * `weld` (opcional) é a soldagem já calculada (por exemplo, no worker); sem ela, é calculada uma vez por
 * malha e guardada.
 */
export function projectSurfaces(
  mesh: TriMesh,
  set: SurfaceSet,
  input: ProjectionInput,
  weld?: Uint32Array,
): ReadResult<Projection> {
  try {
    if (!checked.has(mesh)) {
      const error = meshError(mesh);
      if (error) return fail(error);
      checked.add(mesh);
    }
    return projectChecked(mesh, set, input, weld);
  } catch {
    return fail('Não foi possível projetar as superfícies escolhidas.');
  }
}

/**
 * Acrescenta as linhas de piso (cotas Z em mm) a um desenho já projetado, na largura do contorno.
 * Barato: só olha os retângulos do contorno, então trocar as cotas não refaz a geometria.
 */
export function addFloorLines(drawing: Drawing, pisosMm: readonly number[]): ReadResult<Drawing> {
  if (pisosMm.length > PROJECTION_LIMITS.maxFloorLines) return fail('Linhas de piso demais.');
  if (pisosMm.some((z) => !Number.isFinite(z) || Math.abs(z) > MAX_COORD_MM)) {
    return fail('Há uma cota de piso inválida.');
  }
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const s of drawing.shapes) {
    if (s.layer !== PROJECTED_LAYERS.contorno) continue;
    for (const p of s.points) {
      if (p.x < x0) x0 = p.x;
      if (p.x > x1) x1 = p.x;
    }
  }
  const base = drawing.shapes.filter((s) => s.layer !== PROJECTED_LAYERS.pavimentos);
  if (pisosMm.length === 0 || !(x1 > x0)) return { ok: true, value: { ...drawing, shapes: base } };
  const floors: DrawingShape[] = pisosMm.map((z) => ({
    layer: PROJECTED_LAYERS.pavimentos,
    closed: false,
    points: [
      { x: x0, y: z },
      { x: x1, y: z },
    ],
  }));
  return { ok: true, value: { ...drawing, shapes: [...base, ...floors] } };
}
