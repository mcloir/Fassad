/**
 * Leitor de OBJ (ADR 0026, fase 1): bytes de um OBJ em texto → malha triangulada neutra em mm, Z para
 * cima. Escrito à mão, sem dependência. Só `v`, `f`, `g` e `o` são lidos; `mtllib`, `usemtl` e qualquer
 * referência a arquivo são ignorados (nunca abre nem resolve caminho). Nomes de grupo ficam só na malha
 * devolvida, limpos; o chamador não deve levá-los ao projeto salvo, aos ids nem às exportações.
 */
import type { ReadResult } from '@fassad/core';
import {
  BAD_AXIS,
  BAD_INDEX,
  BAD_NUMBER_OBJ,
  BAD_STRUCTURE_OBJ,
  BAD_UNIT,
  fail,
  FILE_TOO_LARGE_OBJ,
  MAX_COORD_MM,
  MAX_FACE_VERTICES,
  MAX_FACES,
  MAX_GROUPS,
  MAX_LINE_BYTES,
  MAX_LINES,
  MAX_NAME_CHARS,
  MAX_OBJ_BYTES,
  MAX_TRIANGLES,
  MAX_VERTICES,
  NO_FACES,
  NOT_TEXT_OBJ,
  TOO_MANY_OBJ,
} from './limits';

export type ObjUnit = 'mm' | 'cm' | 'm' | 'in';
export type UpAxis = 'y' | 'z';

export interface ObjOptions {
  /** Obrigatória e sem valor padrão: o OBJ não tem unidade (ADR 0026). */
  unit: ObjUnit;
  /** Eixo vertical do arquivo; a malha sai sempre com Z para cima. */
  upAxis: UpAxis;
}

export interface Mesh {
  /** x, y, z em mm, três números por vértice. */
  vertices: Float64Array;
  /** Três índices de vértice por triângulo. */
  triangles: Uint32Array;
  /** Índice em `groups` por triângulo; -1 quando o triângulo está fora de qualquer grupo. */
  triangleGroup: Int32Array;
  /** Nomes de grupo limpos (só para a tela de seleção; nunca persistir). */
  groups: string[];
  /** Linhas com diretivas não lidas (textura, normais, linhas soltas etc.), só contadas. */
  ignoredLines: number;
}

export const UNIT_MM: Readonly<Record<ObjUnit, number>> = { mm: 1, cm: 10, m: 1000, in: 25.4 };

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const INTEGER = /^[+-]?\d+$/;

/** Controle, formato (inclui direção de texto e invisíveis) e separadores de linha e parágrafo. */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

/** Nome limpo: sem controle nem caractere invisível ou de direção, sem espaços nas pontas, até 64. */
export function cleanName(raw: string): string {
  let out = '';
  for (const ch of raw) {
    if (HIDDEN.test(ch)) continue;
    out += ch;
    if (out.length >= MAX_NAME_CHARS) break;
  }
  return out.trim();
}

function looksBinary(bytes: Uint8Array): boolean {
  for (const b of bytes) {
    if (b === 0 || (b < 32 && b !== 9 && b !== 10 && b !== 13)) return true;
  }
  return false;
}

interface State {
  vertices: number[];
  triangles: number[];
  triangleGroup: number[];
  faces: number;
  group: number;
  groups: string[];
  groupIds: Map<string, number>;
  ignored: number;
  scale: number;
  up: UpAxis;
}

function parseVertex(tokens: string[], s: State): string | null {
  if (tokens.length < 4) return BAD_STRUCTURE_OBJ;
  if (s.vertices.length / 3 >= MAX_VERTICES) return TOO_MANY_OBJ;
  const v: number[] = [];
  for (let i = 1; i <= 3; i++) {
    const token = tokens[i] ?? '';
    if (!NUMBER.test(token)) return BAD_NUMBER_OBJ;
    const value = Number(token) * s.scale;
    if (!Number.isFinite(value) || Math.abs(value) > MAX_COORD_MM) return BAD_NUMBER_OBJ;
    v.push(value);
  }
  const [x = 0, y = 0, z = 0] = v;
  // Y para cima vira Z para cima, mantendo a orientação: (x, y, z) → (x, -z, y).
  if (s.up === 'y') s.vertices.push(x, -z, y);
  else s.vertices.push(x, y, z);
  return null;
}

function faceIndex(token: string, count: number): number | null {
  const head = token.split('/', 1)[0] ?? '';
  if (!INTEGER.test(head)) return null;
  const n = Number(head);
  const index = n < 0 ? count + n : n - 1;
  return Number.isSafeInteger(n) && n !== 0 && index >= 0 && index < count ? index : null;
}

function parseFace(tokens: string[], s: State): string | null {
  const n = tokens.length - 1;
  if (n < 3) return BAD_STRUCTURE_OBJ;
  if (n > MAX_FACE_VERTICES || s.faces >= MAX_FACES) return TOO_MANY_OBJ;
  // Confere o total depois da triangulação antes de alocar qualquer coisa.
  if (s.triangles.length / 3 + (n - 2) > MAX_TRIANGLES) return TOO_MANY_OBJ;
  const count = s.vertices.length / 3;
  const idx: number[] = [];
  for (let i = 1; i <= n; i++) {
    const index = faceIndex(tokens[i] ?? '', count);
    if (index === null) return BAD_INDEX;
    idx.push(index);
  }
  const first = idx[0] ?? 0;
  for (let i = 1; i < n - 1; i++) {
    s.triangles.push(first, idx[i] ?? 0, idx[i + 1] ?? 0);
    s.triangleGroup.push(s.group);
  }
  s.faces++;
  return null;
}

function parseGroup(tokens: string[], s: State): string | null {
  const name = cleanName(tokens.slice(1).join(' '));
  if (name === '') {
    s.group = -1;
    return null;
  }
  let id = s.groupIds.get(name);
  if (id === undefined) {
    if (s.groups.length >= MAX_GROUPS) return TOO_MANY_OBJ;
    id = s.groups.length;
    s.groups.push(name);
    s.groupIds.set(name, id);
  }
  s.group = id;
  return null;
}

function parseLine(line: string, s: State): string | null {
  const tokens = line.split(/[ \t]+/).filter((t) => t !== '');
  const key = tokens[0];
  if (key === undefined || key.startsWith('#')) return null;
  if (key === 'v') return parseVertex(tokens, s);
  if (key === 'f') return parseFace(tokens, s);
  if (key === 'g' || key === 'o') return parseGroup(tokens, s);
  // vt, vn, mtllib, usemtl, s, l, p…: só contados; nenhum caminho é aberto.
  s.ignored++;
  return null;
}

/** Quebra os bytes em linhas (ASCII/latin1; nomes são limpos depois), conferindo tamanho e contagem. */
function* lines(bytes: Uint8Array): Generator<string | { error: string }> {
  let start = 0;
  let count = 0;
  for (let i = 0; i <= bytes.length; i++) {
    if (i < bytes.length && bytes[i] !== 10) continue;
    if (++count > MAX_LINES) {
      yield { error: TOO_MANY_OBJ };
      return;
    }
    if (i - start > MAX_LINE_BYTES) {
      yield { error: BAD_STRUCTURE_OBJ };
      return;
    }
    // Comentário ou linha em branco: nem monta o texto (poupa tempo em arquivos grandes).
    const head = bytes[start];
    const skip = head === 35 || head === 13 || i === start;
    yield skip ? '' : String.fromCharCode(...bytes.subarray(start, i)).replace(/\r$/, '');
    start = i + 1;
  }
}

export function readObj(bytes: Uint8Array, options: ObjOptions): ReadResult<Mesh> {
  if (!Object.hasOwn(UNIT_MM, options.unit)) return fail(BAD_UNIT);
  const scale = UNIT_MM[options.unit];
  if (options.upAxis !== 'y' && options.upAxis !== 'z') return fail(BAD_AXIS);
  if (bytes.length > MAX_OBJ_BYTES) return fail(FILE_TOO_LARGE_OBJ);
  if (looksBinary(bytes)) return fail(NOT_TEXT_OBJ);
  const s: State = {
    vertices: [],
    triangles: [],
    triangleGroup: [],
    faces: 0,
    group: -1,
    groups: [],
    groupIds: new Map(),
    ignored: 0,
    scale,
    up: options.upAxis,
  };
  for (const line of lines(bytes)) {
    if (typeof line !== 'string') return fail(line.error);
    const error = parseLine(line, s);
    if (error !== null) return fail(error);
  }
  if (s.triangles.length === 0) return fail(NO_FACES);
  return {
    ok: true,
    value: {
      vertices: Float64Array.from(s.vertices),
      triangles: Uint32Array.from(s.triangles),
      triangleGroup: Int32Array.from(s.triangleGroup),
      groups: s.groups,
      ignoredLines: s.ignored,
    },
  };
}
