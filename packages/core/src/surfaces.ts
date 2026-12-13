/**
 * Superfícies candidatas de um modelo 3D (ADR 0026): agrupa os triângulos coplanares e vizinhos de uma
 * malha neutra (mm, Z para cima) para o usuário escolher quais compõem a fachada. TypeScript puro; o
 * modelo é entrada não confiável: a malha é conferida e o que não serve é contado, nunca cortado em
 * silêncio. Custo linear (vizinhança por hash de arestas + união de conjuntos), sem comparar tudo com tudo.
 */
import type { ReadResult } from './project-file';
import { MAX_COORD_MM } from './units';

/** Malha neutra: x, y, z em mm (3 números por vértice) e 3 índices por triângulo. */
export interface TriMesh {
  vertices: ArrayLike<number>;
  triangles: ArrayLike<number>;
}

/** Tetos de sanidade (não são parâmetros técnicos nem normativos). */
export const SURFACE_LIMITS = { maxTriangles: 1_000_000, maxSurfaces: 5_000 } as const;
/**
 * Tolerâncias de sanidade geométrica: ângulo entre normais, distância entre planos, soldagem de vértices
 * duplicados e área mínima de um triângulo.
 */
export const SURFACE_TOLERANCES = {
  angleDeg: 1,
  planeMm: 2,
  weldMm: 0.1,
  minAreaMm2: 1e-3,
} as const;

export type Vec3 = [number, number, number];

export interface MeshSurface {
  /** Posição na lista (maior área primeiro); é o que a tela de seleção e a projeção usam. */
  id: number;
  /** Índices dos triângulos da malha. */
  triangles: number[];
  /** Normal unitária (o sentido é o do primeiro triângulo; a tela deixa inverter). */
  normal: Vec3;
  areaMm2: number;
  min: Vec3;
  max: Vec3;
}

export interface SurfaceSet {
  surfaces: MeshSurface[];
  /** Triângulos de área nula ou não finita, descartados. */
  degenerate: number;
  /** Superfícies além do teto, não listadas (as menores). */
  omitted: number;
}

const WELD_LIMIT = 1 << 26;
const fail = (error: string): ReadResult<never> => ({ ok: false, error });

export const MESH_TOO_BIG = 'O modelo passa do limite de triângulos para listar superfícies.';
export const MESH_INVALID = 'O modelo tem vértice ou índice inválido.';

/** Confere o formato e os números da malha; devolve `null` se estiver tudo certo. */
export function meshError(mesh: TriMesh): string | null {
  const { vertices: v, triangles: t } = mesh;
  if (t.length % 3 !== 0 || v.length % 3 !== 0 || v.length / 3 >= WELD_LIMIT) return MESH_INVALID;
  if (t.length / 3 > SURFACE_LIMITS.maxTriangles) return MESH_TOO_BIG;
  for (let i = 0; i < v.length; i++) {
    const c = v[i]!;
    if (!Number.isFinite(c) || Math.abs(c) > MAX_COORD_MM) return MESH_INVALID;
  }
  const count = v.length / 3;
  for (let i = 0; i < t.length; i++) {
    const n = t[i]!;
    if (!Number.isInteger(n) || n < 0 || n >= count) return MESH_INVALID;
  }
  return null;
}

/** Une vértices duplicados (mesma posição dentro da tolerância): devolve o id soldado de cada vértice. */
export function weldVertices(mesh: TriMesh): Uint32Array {
  const count = mesh.vertices.length / 3;
  const out = new Uint32Array(count);
  const seen = new Map<string, number>();
  const q = SURFACE_TOLERANCES.weldMm;
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(mesh.vertices[3 * i]! / q)},${Math.round(mesh.vertices[3 * i + 1]! / q)},${Math.round(mesh.vertices[3 * i + 2]! / q)}`;
    let id = seen.get(key);
    if (id === undefined) {
      id = seen.size;
      seen.set(key, id);
    }
    out[i] = id;
  }
  return out;
}

interface TriInfo {
  /** Normal unitária; vazio se o triângulo é degenerado. */
  n: Vec3 | null;
  area: number;
  offset: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

export const vertexAt = (mesh: TriMesh, i: number): Vec3 => [
  mesh.vertices[3 * i]!,
  mesh.vertices[3 * i + 1]!,
  mesh.vertices[3 * i + 2]!,
];

function triInfo(mesh: TriMesh, w: Uint32Array, t: number): TriInfo {
  const i = [mesh.triangles[3 * t]!, mesh.triangles[3 * t + 1]!, mesh.triangles[3 * t + 2]!];
  const dead: TriInfo = { n: null, area: 0, offset: 0 };
  if (w[i[0]!] === w[i[1]!] || w[i[1]!] === w[i[2]!] || w[i[0]!] === w[i[2]!]) return dead;
  const p0 = vertexAt(mesh, i[0]!);
  const c = cross(sub(vertexAt(mesh, i[1]!), p0), sub(vertexAt(mesh, i[2]!), p0));
  const l = len(c);
  const area = l / 2;
  if (!Number.isFinite(area) || area < SURFACE_TOLERANCES.minAreaMm2) return dead;
  const n: Vec3 = [c[0] / l, c[1] / l, c[2] / l];
  return { n, area, offset: dot(n, p0) };
}

class DisjointSets {
  private readonly parent: Int32Array;
  constructor(size: number) {
    this.parent = Int32Array.from({ length: size }, (_, i) => i);
  }
  find(x: number): number {
    let r = x;
    while (this.parent[r] !== r) r = this.parent[r]!;
    let c = x;
    while (this.parent[c] !== r) {
      const next = this.parent[c]!;
      this.parent[c] = r;
      c = next;
    }
    return r;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

const COS_ANGLE = Math.cos((SURFACE_TOLERANCES.angleDeg * Math.PI) / 180);

function coplanar(a: TriInfo, b: TriInfo): boolean {
  const d = dot(a.n!, b.n!);
  if (Math.abs(d) < COS_ANGLE) return false;
  const sign = d < 0 ? -1 : 1;
  return Math.abs(a.offset - sign * b.offset) <= SURFACE_TOLERANCES.planeMm;
}

/** Une triângulos vizinhos (aresta em comum) e coplanares. Arestas compartilhadas por 3 ou mais também. */
function joinNeighbours(mesh: TriMesh, w: Uint32Array, info: TriInfo[], sets: DisjointSets): void {
  const first = new Map<number, number>();
  for (let t = 0; t < info.length; t++) {
    if (!info[t]!.n) continue;
    const v = [0, 1, 2].map((k) => w[mesh.triangles[3 * t + k]!]!);
    for (let k = 0; k < 3; k++) {
      const a = v[k]!;
      const b = v[(k + 1) % 3]!;
      const key = Math.min(a, b) * WELD_LIMIT + Math.max(a, b);
      const other = first.get(key);
      if (other === undefined) first.set(key, t);
      else if (coplanar(info[t]!, info[other]!)) sets.union(other, t);
    }
  }
}

function buildSurface(mesh: TriMesh, info: TriInfo[], tris: number[]): MeshSurface {
  const ref = info[tris[0]!]!.n!;
  const sum: Vec3 = [0, 0, 0];
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let area = 0;
  for (const t of tris) {
    const { n, area: a } = info[t]!;
    const s = dot(n!, ref) < 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) sum[k] = sum[k]! + s * a * n![k]!;
    area += a;
    for (let k = 0; k < 3; k++) {
      const p = vertexAt(mesh, mesh.triangles[3 * t + k]!);
      for (let c = 0; c < 3; c++) {
        min[c] = Math.min(min[c]!, p[c]!);
        max[c] = Math.max(max[c]!, p[c]!);
      }
    }
  }
  const l = len(sum);
  const normal: Vec3 = l > 0 ? [sum[0] / l, sum[1] / l, sum[2] / l] : [...ref];
  return { id: 0, triangles: tris, normal, areaMm2: area, min, max };
}

/** Agrupa os triângulos em superfícies candidatas, da maior área para a menor. */
export function groupSurfaces(mesh: TriMesh): ReadResult<SurfaceSet> {
  const error = meshError(mesh);
  if (error) return fail(error);
  const w = weldVertices(mesh);
  const count = mesh.triangles.length / 3;
  const info = Array.from({ length: count }, (_, t) => triInfo(mesh, w, t));
  const sets = new DisjointSets(count);
  joinNeighbours(mesh, w, info, sets);
  const groups = new Map<number, number[]>();
  let degenerate = 0;
  for (let t = 0; t < count; t++) {
    if (!info[t]!.n) {
      degenerate++;
      continue;
    }
    const root = sets.find(t);
    const list = groups.get(root);
    if (list) list.push(t);
    else groups.set(root, [t]);
  }
  const all = [...groups.values()].map((tris) => buildSurface(mesh, info, tris));
  all.sort((a, b) => b.areaMm2 - a.areaMm2);
  const kept = all.slice(0, SURFACE_LIMITS.maxSurfaces);
  kept.forEach((s, i) => (s.id = i));
  return {
    ok: true,
    value: { surfaces: kept, degenerate, omitted: all.length - kept.length },
  };
}
