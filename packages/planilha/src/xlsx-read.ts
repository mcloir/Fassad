/**
 * Leitura do XLSX preenchido (ADR 0004): ZIP com limites (`zip.ts`), XML mínimo (`xml.ts`), só a aba
 * escolhida pelas relações do livro. Células esparsas: a referência é validada e conferida contra os
 * limites antes de guardar qualquer coisa; `<dimension>` é ignorado.
 */
import { MAX_FILE_CHARS, type Cell, type ReadResult } from '@fassad/core';
import { strFromU8 } from 'fflate';
import {
  MAX_CELL_CHARS,
  MAX_CELLS,
  MAX_COLS,
  MAX_ROWS,
  TOO_BIG,
  fail,
  unneutralize,
} from './limits';
import { scanXml } from './xml';
import { openZip, type Zip } from './zip';

const BAD = 'O arquivo não é um XLSX válido.';
const MAX_SHARED = 1_000_000;
/** Aba preferida; sem ela, vale a primeira. */
export const SURVEY_SHEET = 'Levantamento';

function xmlOf(zip: Zip, name: string): ReadResult<string> {
  const bytes = zip.read(name);
  return bytes.ok ? { ok: true, value: strFromU8(bytes.value) } : bytes;
}

/** Caminho da aba no ZIP, pelas relações do livro; só dentro de `xl/worksheets/`. */
function sheetPath(zip: Zip): ReadResult<string> {
  const book = xmlOf(zip, 'xl/workbook.xml');
  const rels = xmlOf(zip, 'xl/_rels/workbook.xml.rels');
  if (!book.ok) return book;
  if (!rels.ok) return rels;
  const sheets: { name: string; rid: string }[] = [];
  const scanBook = scanXml(book.value, {
    open: (tag, attrs) => {
      if (tag === 'sheet')
        sheets.push({ name: attrs.get('name') ?? '', rid: attrs.get('r:id') ?? '' });
    },
    close: () => {},
    text: () => {},
  });
  const targets = new Map<string, string>();
  const scanRels = scanXml(rels.value, {
    open: (tag, attrs) => {
      if (tag === 'Relationship') targets.set(attrs.get('Id') ?? '', attrs.get('Target') ?? '');
    },
    close: () => {},
    text: () => {},
  });
  if (!scanBook.ok) return scanBook;
  if (!scanRels.ok) return scanRels;
  const chosen = sheets.find((s) => s.name === SURVEY_SHEET) ?? sheets[0];
  const target = chosen ? targets.get(chosen.rid) : undefined;
  if (!target) return fail(BAD);
  const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  return /^xl\/worksheets\/[A-Za-z0-9_]{1,64}\.xml$/.test(path) && zip.has(path)
    ? { ok: true, value: path }
    : fail(BAD);
}

function sharedStrings(zip: Zip): ReadResult<string[]> {
  if (!zip.has('xl/sharedStrings.xml')) return { ok: true, value: [] };
  const xml = xmlOf(zip, 'xl/sharedStrings.xml');
  if (!xml.ok) return xml;
  const out: string[] = [];
  let current: string | null = null;
  let inText = false;
  let phonetic = 0;
  let tooMany = false;
  const scan = scanXml(xml.value, {
    open: (tag, _a, self) => {
      if (tag === 'si') current = '';
      else if (tag === 'rPh' && !self) phonetic++;
      else if (tag === 't' && !self) inText = true;
    },
    close: (tag) => {
      if (tag === 'si' && current !== null) {
        if (out.length >= MAX_SHARED) tooMany = true;
        else out.push(current);
        current = null;
      } else if (tag === 'rPh') phonetic = Math.max(0, phonetic - 1);
      else if (tag === 't') inText = false;
    },
    text: (t) => {
      if (inText && phonetic === 0 && current !== null) current += t;
    },
  });
  if (!scan.ok) return scan;
  return tooMany ? fail(TOO_BIG) : { ok: true, value: out };
}

const REF = /^([A-Z]{1,3})([1-9]\d{0,6})$/;

function parseRef(ref: string): { row: number; col: number } | null {
  const m = REF.exec(ref);
  if (!m) return null;
  let col = 0;
  for (const ch of m[1]!) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(m[2]) - 1, col: col - 1 };
}

interface CellState {
  row: number;
  col: number;
  type: string;
  value: string;
  inValue: boolean;
}

function cellValue(c: CellState, shared: readonly string[]): Cell | undefined {
  const v = c.value.trim();
  switch (c.type) {
    case 's': {
      if (!/^\d{1,7}$/.test(v)) return undefined;
      const text = shared[Number(v)];
      return text === undefined ? undefined : text;
    }
    case 'inlineStr':
    case 'str':
    case 'd':
      return c.value;
    case 'b':
      return v === '1' ? '1' : '0';
    case 'e':
      return null;
    default: {
      if (v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : c.value;
    }
  }
}

/** Bytes do XLSX → tabela da aba de levantamento (ou da primeira). */
export function readXlsx(bytes: Uint8Array): ReadResult<Cell[][]> {
  if (bytes.length > MAX_FILE_CHARS) return fail('O arquivo passa de 20 MB.');
  const zip = openZip(bytes);
  if (!zip.ok) return zip;
  const path = sheetPath(zip.value);
  if (!path.ok) return path;
  const shared = sharedStrings(zip.value);
  if (!shared.ok) return shared;
  const xml = xmlOf(zip.value, path.value);
  if (!xml.ok) return xml;
  return readSheet(xml.value, shared.value);
}

interface SheetScan {
  rows: Map<number, Cell[]>;
  row: number;
  col: number;
  cell: CellState | null;
  count: number;
  error: string;
}

function openRow(st: SheetScan, r: string | undefined) {
  st.row = r === undefined ? st.row + 1 : /^[1-9]\d{0,6}$/.test(r) ? Number(r) - 1 : -2;
  st.col = -1;
  if (st.row === -2 || st.row < 0) st.error = BAD;
  else if (st.row >= MAX_ROWS) st.error = TOO_BIG;
}

function openCell(st: SheetScan, attrs: Map<string, string>, self: boolean) {
  const ref = attrs.get('r');
  const pos = ref === undefined ? { row: st.row, col: st.col + 1 } : parseRef(ref);
  if (!pos || pos.row < 0) st.error = BAD;
  else if (pos.row >= MAX_ROWS || pos.col >= MAX_COLS || ++st.count > MAX_CELLS) st.error = TOO_BIG;
  else {
    st.col = pos.col;
    st.cell = self ? null : { ...pos, type: attrs.get('t') ?? 'n', value: '', inValue: false };
  }
}

function readSheet(xml: string, shared: readonly string[]): ReadResult<Cell[][]> {
  const st: SheetScan = { rows: new Map(), row: -1, col: -1, cell: null, count: 0, error: '' };
  const scan = scanXml(xml, {
    open: (tag, attrs, self) => {
      if (st.error) return;
      if (tag === 'row') openRow(st, attrs.get('r'));
      else if (tag === 'c') openCell(st, attrs, self);
      else if (st.cell && (tag === 'v' || tag === 't') && !self) st.cell.inValue = true;
    },
    close: (tag) => {
      if (st.error || !st.cell) return;
      if (tag === 'v' || tag === 't') st.cell.inValue = false;
      else if (tag === 'c') {
        st.error = storeCell(st.rows, st.cell, shared);
        st.cell = null;
      }
    },
    text: (t) => {
      if (st.cell?.inValue && st.cell.value.length <= MAX_CELL_CHARS) st.cell.value += t;
    },
  });
  if (!scan.ok) return scan;
  if (st.error) return fail(st.error);
  let last = -1;
  for (const r of st.rows.keys()) last = Math.max(last, r);
  return { ok: true, value: Array.from({ length: last + 1 }, (_, i) => st.rows.get(i) ?? []) };
}

function storeCell(rows: Map<number, Cell[]>, c: CellState, shared: readonly string[]): string {
  if (c.value.length > MAX_CELL_CHARS) return TOO_BIG;
  const value = cellValue(c, shared);
  if (value === undefined) return BAD;
  const text = typeof value === 'string' ? unneutralize(value) : value;
  if (typeof text === 'string' && text.length > MAX_CELL_CHARS) return TOO_BIG;
  const list = rows.get(c.row) ?? [];
  while (list.length < c.col) list.push(null);
  list[c.col] = text;
  rows.set(c.row, list);
  return '';
}
