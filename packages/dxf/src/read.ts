/**
 * Leitor de DXF ASCII 2D (ADR 0007): LINE, LWPOLYLINE e POLYLINE/VERTEX viram formas neutras por
 * camada; o resto é só contado. Nenhum texto do arquivo é guardado, exceto os nomes das camadas
 * (sem caracteres de controle). Tudo é conferido e a leitura é linear.
 */
import { strFromU8 } from 'fflate';
import {
  type Drawing,
  type DrawingPoint,
  type DrawingShape,
  type DrawingUnit,
  type ReadResult,
} from '@fassad/core';
import {
  BAD_NUMBER,
  BAD_STRUCTURE,
  FILE_TOO_LARGE_DXF,
  IS_DWG,
  MAX_COORD,
  MAX_DXF_BYTES,
  MAX_ENTITIES,
  MAX_LAYER_CHARS,
  MAX_LAYERS,
  MAX_VERTICES,
  NOT_TEXT_DXF,
  TOO_MANY,
  fail,
} from './limits';

interface Pair {
  code: number;
  value: string;
}

/** Cursor sobre os pares código/valor do texto, sem criar um vetor com todas as linhas. */
class Pairs {
  private pos = 0;
  constructor(private readonly text: string) {}

  private line(): string | null {
    if (this.pos >= this.text.length) return null;
    let end = this.text.indexOf('\n', this.pos);
    if (end < 0) end = this.text.length;
    const raw = this.text.slice(this.pos, end);
    this.pos = end + 1;
    return raw.endsWith('\r') ? raw.slice(0, -1) : raw;
  }

  /** Próximo par; null no fim; `'bad'` quando o código não é um inteiro de DXF. */
  next(): Pair | null | 'bad' {
    const c = this.line();
    if (c === null) return null;
    const v = this.line();
    if (v === null) return 'bad';
    const t = c.trim();
    if (!/^\d{1,4}$/.test(t)) return 'bad';
    return { code: Number(t), value: v };
  }
}

/** Nome de camada seguro: sem controles nem marcas de direção, com tamanho limitado. */
export function cleanLayerName(raw: string): string {
  const s = raw
    .replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, '')
    .trim()
    .slice(0, MAX_LAYER_CHARS);
  return s === '' ? '0' : s;
}

function num(value: string): number | null {
  const t = value.trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && Math.abs(n) <= MAX_COORD ? n : null;
}

const UNIT_OF_INSUNITS: Record<number, DrawingUnit> = { 4: 'mm', 5: 'cm', 6: 'm' };

/** Estado de uma entidade em leitura: o tipo e o que se acumulou dos pares. */
interface Entity {
  type: string;
  layer: string;
  flags: number;
  pts: DrawingPoint[];
  /** x pendente de um par 10/20 (o 20 fecha o ponto). */
  x: number | null;
  /** LINE: segundo ponto (códigos 11/21). */
  x2: number | null;
  y2: number | null;
  bulge: boolean;
  bad: boolean;
  /** Vértices demais numa só entidade. */
  big: boolean;
  /** Entidade do espaço papel (código 67 = 1): carimbo e molduras de folha, não a fachada. */
  paper: boolean;
}

const blank = (type: string): Entity => ({
  type,
  layer: '0',
  flags: 0,
  pts: [],
  x: null,
  x2: null,
  y2: null,
  bulge: false,
  bad: false,
  big: false,
  paper: false,
});

function feed(e: Entity, p: Pair) {
  switch (p.code) {
    case 8:
      e.layer = cleanLayerName(p.value);
      break;
    case 70:
      e.flags = Number(p.value.trim()) || 0;
      break;
    case 67:
      e.paper = p.value.trim() === '1';
      break;
    case 10:
    case 11: {
      const v = num(p.value);
      if (v === null) e.bad = true;
      if (p.code === 10) e.x = v;
      else e.x2 = v;
      break;
    }
    case 20:
    case 21: {
      const v = num(p.value);
      if (v === null) e.bad = true;
      if (p.code === 20 && e.x !== null && v !== null) {
        if (e.pts.length >= MAX_VERTICES) e.big = true;
        else e.pts.push({ x: e.x, y: v });
      }
      if (p.code === 21) e.y2 = v;
      break;
    }
    case 42:
      if ((Number(p.value.trim()) || 0) !== 0) e.bulge = true;
      break;
    default:
  }
}

interface State {
  shapes: DrawingShape[];
  layers: Set<string>;
  entities: number;
  vertices: number;
  ignored: number;
  arcs: number;
  insUnits: number | null;
  /** POLYLINE aberta, esperando VERTEX até SEQEND. */
  poly: Entity | null;
  /** Motivo da recusa, quando houve. */
  error: string | null;
}

function pushShape(st: State, layer: string, closed: boolean, points: DrawingPoint[]) {
  st.layers.add(layer);
  st.vertices += points.length;
  st.shapes.push({ layer, closed, points });
}

function refuse(st: State, error: string): false {
  st.error ??= error;
  return false;
}

/** Fecha a entidade lida e a transforma em forma (ou a conta como ignorada). Devolve false se passou do limite. */
function finish(st: State, e: Entity): boolean {
  st.entities++;
  if (st.entities > MAX_ENTITIES) return refuse(st, TOO_MANY);
  if (e.big) return refuse(st, TOO_MANY);
  if (e.bad) return refuse(st, BAD_NUMBER);
  const closed = (e.flags & 1) === 1;
  if (e.paper) st.ignored++;
  else if (e.type === 'LINE') {
    if (e.pts.length === 1 && e.x2 !== null && e.y2 !== null) {
      pushShape(st, e.layer, false, [e.pts[0]!, { x: e.x2, y: e.y2 }]);
    } else st.ignored++;
  } else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') {
    // POLYLINE 3D (8), malha (16) e face (64) não são elevação 2D.
    const unsupported = e.type === 'POLYLINE' && (e.flags & (8 | 16 | 64)) !== 0;
    if (e.pts.length >= 2 && !unsupported) {
      if (e.bulge) st.arcs++;
      pushShape(st, e.layer, closed, e.pts);
    } else st.ignored++;
  } else st.ignored++;
  return st.vertices <= MAX_VERTICES && st.layers.size <= MAX_LAYERS ? true : refuse(st, TOO_MANY);
}

/** Trata o início de uma entidade (código 0); devolve false se algum limite estourou. */
function begin(st: State, cur: Entity | null, type: string): { ok: boolean; next: Entity | null } {
  if (cur && !finish(st, cur)) return { ok: false, next: null };
  if (type === 'VERTEX' && st.poly) return { ok: true, next: blank('VERTEX') };
  if (type === 'SEQEND' && st.poly) {
    const poly = st.poly;
    st.poly = null;
    return { ok: finish(st, poly), next: null };
  }
  const e = blank(type);
  if (type === 'POLYLINE') st.poly = e;
  return { ok: true, next: type === 'POLYLINE' ? null : e };
}

/** Vértice de POLYLINE: entra na polilinha aberta (vértices de controle de spline, flag 16, não). */
function takeVertex(st: State, v: Entity) {
  if (!st.poly || v.bad || v.pts.length !== 1 || (v.flags & 16) !== 0) return;
  st.poly.pts.push(v.pts[0]!);
}

function readEntities(pairs: Pairs, st: State): boolean {
  let cur: Entity | null = null;
  for (;;) {
    const p = pairs.next();
    if (p === 'bad') return false;
    if (p === null) break;
    if (p.code === 0) {
      if (cur?.type === 'VERTEX' && st.poly) {
        takeVertex(st, cur);
        cur = null;
      }
      if (p.value.trim() === 'ENDSEC') {
        if (cur && !finish(st, cur)) return false;
        return !st.poly || finish(st, st.poly);
      }
      const r = begin(st, cur, p.value.trim());
      if (!r.ok) return false;
      cur = r.next;
    } else if (cur) feed(cur, p);
    else if (st.poly && (p.code === 8 || p.code === 67 || p.code === 70)) {
      feed(st.poly, p);
    }
  }
  return false;
}

/** Pula uma seção até o ENDSEC; no cabeçalho, só lê `$INSUNITS`. */
function skipSection(pairs: Pairs, st: State, header: boolean): boolean {
  let var0 = '';
  for (;;) {
    const p = pairs.next();
    if (p === 'bad' || p === null) return false;
    if (p.code === 0) {
      if (p.value.trim() === 'ENDSEC') return true;
      continue;
    }
    if (header && p.code === 9) var0 = p.value.trim();
    else if (header && var0 === '$INSUNITS' && p.code === 70) {
      st.insUnits = Number(p.value.trim());
      var0 = '';
    }
  }
}

function newState(): State {
  return {
    shapes: [],
    layers: new Set(),
    entities: 0,
    vertices: 0,
    ignored: 0,
    arcs: 0,
    insUnits: null,
    poly: null,
    error: null,
  };
}

/** Percorre as seções até o EOF; devolve se achou a seção de entidades, ou a mensagem de recusa. */
function readSections(pairs: Pairs, st: State): { entities: boolean } | { error: string } {
  let sawEntities = false;
  for (;;) {
    const p = pairs.next();
    if (p === 'bad') return { error: BAD_STRUCTURE };
    if (p === null || (p.code === 0 && p.value.trim() === 'EOF')) return { entities: sawEntities };
    if (p.code !== 0 || p.value.trim() !== 'SECTION') continue;
    const name = pairs.next();
    if (name === 'bad' || name === null || name.code !== 2) return { error: BAD_STRUCTURE };
    const section = name.value.trim();
    if (section === 'ENTITIES') sawEntities = true;
    const ok =
      section === 'ENTITIES'
        ? readEntities(pairs, st)
        : skipSection(pairs, st, section === 'HEADER');
    if (!ok) return { error: st.error ?? BAD_STRUCTURE };
  }
}

/** Lê o DXF. A estrutura mal formada ou qualquer limite estourado recusa o arquivo inteiro. */
export function readDxf(bytes: Uint8Array): ReadResult<Drawing> {
  if (bytes.length > MAX_DXF_BYTES) return fail(FILE_TOO_LARGE_DXF);
  const head = strFromU8(bytes.subarray(0, 32), true);
  if (/^AC10\d\d/.test(head)) return fail(IS_DWG);
  if (head.startsWith('AutoCAD Binary DXF') || bytes.subarray(0, 1024).includes(0)) {
    return fail(NOT_TEXT_DXF);
  }
  const st = newState();
  const sections = readSections(new Pairs(strFromU8(bytes)), st);
  if ('error' in sections) return fail(sections.error);
  if (!sections.entities) return fail(BAD_STRUCTURE);
  if (st.layers.size > MAX_LAYERS) return fail(TOO_MANY);
  return {
    ok: true,
    value: {
      shapes: st.shapes,
      ignoredEntities: st.ignored,
      approximatedArcs: st.arcs,
      suggestedUnit: st.insUnits === null ? null : (UNIT_OF_INSUNITS[st.insUnits] ?? null),
    },
  };
}
