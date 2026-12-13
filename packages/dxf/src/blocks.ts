/**
 * Geometria de arcos, círculos e blocos (INSERT) do leitor de DXF (ADR 0027). Puro: recebe números e
 * devolve pontos. Os limites (entidades, vértices, camadas, coordenada) são aplicados por quem recebe as
 * formas, através do `Sink`; aqui só se limita a profundidade de aninhamento.
 */
import type { DrawingPoint } from '@fassad/core';

/** Passo angular da aproximação de arcos e círculos por segmentos (sanidade geométrica, não norma). O erro máximo (flecha) é r·(1 − cos 0,5°) ≈ 0,0000381·r, ex.: 0,19 mm num raio de 5 m. */
export const ARC_STEP_DEG = 1;
/** Aninhamento máximo de blocos (bloco que insere bloco); além disso o INSERT é ignorado e contado. */
export const MAX_BLOCK_DEPTH = 8;

/** Forma ainda sem camada resolvida nem transformação. `arc` marca o que veio de arco ou círculo. */
export interface RawShape {
  layer: string;
  closed: boolean;
  points: DrawingPoint[];
  arc: boolean;
}

/** INSERT lido: nome do bloco, camada, ponto de inserção, escalas e rotação em graus. */
export interface InsertParams {
  name: string;
  layer: string;
  x: number;
  y: number;
  sx: number;
  sy: number;
  rotDeg: number;
}

/** Definição de bloco: ponto-base, formas, inserções aninhadas e quantas entidades foram ignoradas. */
export interface Block {
  base: DrawingPoint;
  shapes: RawShape[];
  inserts: InsertParams[];
  ignored: number;
}

/** Quem recebe as formas expandidas e aplica os limites do leitor. Devolve false quando recusa. */
export interface Sink {
  /** Visita de um INSERT aninhado. */
  visit(): boolean;
  emit(layer: string, closed: boolean, points: DrawingPoint[], arc: boolean): boolean;
  /** Entidades que não puderam virar forma (bloco ausente, escala nula, profundidade, ignoradas). */
  skip(count: number): void;
}

/** Transformação afim 2D: x' = a·x + c·y + e; y' = b·x + d·y + f. */
export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

const RAD = Math.PI / 180;

/** Arco anti-horário de `a0` a `a1` (graus). Nulo se o raio não é positivo ou o arco não tem abertura. */
export function arcPoints(
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
): DrawingPoint[] | null {
  if (!(r > 0)) return null;
  const sweep = (((a1 - a0) % 360) + 360) % 360;
  if (sweep === 0) return null;
  const n = Math.max(2, Math.ceil(sweep / ARC_STEP_DEG));
  const pts: DrawingPoint[] = [];
  for (let i = 0; i <= n; i++) {
    const ang = (a0 + (sweep * i) / n) * RAD;
    pts.push({ x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) });
  }
  return pts;
}

/** Círculo como polígono fechado (o último ponto não repete o primeiro). */
export function circlePoints(cx: number, cy: number, r: number): DrawingPoint[] | null {
  if (!(r > 0)) return null;
  const n = 360 / ARC_STEP_DEG;
  const pts: DrawingPoint[] = [];
  for (let i = 0; i < n; i++) {
    const ang = i * ARC_STEP_DEG * RAD;
    pts.push({ x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) });
  }
  return pts;
}

/** Composição: aplica `inner` e depois `outer`. */
export function compose(outer: Matrix, inner: Matrix): Matrix {
  return {
    a: outer.a * inner.a + outer.c * inner.b,
    b: outer.b * inner.a + outer.d * inner.b,
    c: outer.a * inner.c + outer.c * inner.d,
    d: outer.b * inner.c + outer.d * inner.d,
    e: outer.a * inner.e + outer.c * inner.f + outer.e,
    f: outer.b * inner.e + outer.d * inner.f + outer.f,
  };
}

/** Do sistema do bloco (descontado o ponto-base) para o sistema de quem o insere. */
export function insertMatrix(ins: InsertParams, base: DrawingPoint): Matrix {
  const cos = Math.cos(ins.rotDeg * RAD);
  const sin = Math.sin(ins.rotDeg * RAD);
  const a = ins.sx * cos;
  const b = ins.sx * sin;
  const c = -ins.sy * sin;
  const d = ins.sy * cos;
  return { a, b, c, d, e: ins.x - (a * base.x + c * base.y), f: ins.y - (b * base.x + d * base.y) };
}

function apply(m: Matrix, p: DrawingPoint): DrawingPoint {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
}

/**
 * Expande um INSERT (e os que ele contém) em formas já no sistema do desenho. Camada "0" dentro do bloco
 * herda a camada do INSERT, como no CAD. Devolve false se o `sink` recusou (limite ou coordenada).
 */
export function expandInsert(
  blocks: ReadonlyMap<string, Block>,
  ins: InsertParams,
  parent: Matrix,
  parentLayer: string,
  depth: number,
  sink: Sink,
): boolean {
  const block = blocks.get(ins.name);
  if (!block || depth >= MAX_BLOCK_DEPTH || ins.sx === 0 || ins.sy === 0) {
    sink.skip(1);
    return true;
  }
  const m = compose(parent, insertMatrix(ins, block.base));
  const layer = ins.layer === '0' ? parentLayer : ins.layer;
  if (block.ignored > 0) sink.skip(block.ignored);
  for (const s of block.shapes) {
    const pts: DrawingPoint[] = [];
    for (const p of s.points) pts.push(apply(m, p));
    if (!sink.emit(s.layer === '0' ? layer : s.layer, s.closed, pts, s.arc)) return false;
  }
  for (const child of block.inserts) {
    if (!sink.visit()) return false;
    if (!expandInsert(blocks, child, m, layer, depth + 1, sink)) return false;
  }
  return true;
}
