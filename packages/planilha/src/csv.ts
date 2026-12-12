/**
 * CSV da planilha de levantamento (ADR 0004): UTF-8 com BOM, separador `;`, CRLF, instruções em linhas
 * iniciadas por `#` antes do cabeçalho. A leitura é de passagem única (RFC 4180) e limitada.
 */
import { MAX_FILE_CHARS, type Cell, type ReadResult } from '@fassad/core';
import {
  MAX_CELL_CHARS,
  MAX_CELLS,
  MAX_COLS,
  MAX_ROWS,
  TOO_BIG,
  fail,
  neutralize,
  unneutralize,
} from './limits';

const BOM = '\uFEFF';

function csvField(cell: Cell): string {
  if (cell === null) return '';
  const text = typeof cell === 'number' ? String(cell).replace('.', ',') : neutralize(cell);
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Tabela → texto CSV. `preamble` vira linhas `# …` antes do cabeçalho. */
export function writeCsv(
  table: readonly (readonly Cell[])[],
  preamble: readonly string[] = [],
): string {
  const lines = [
    ...preamble.map((line) => csvField(`# ${line}`)),
    ...table.map((row) => row.map(csvField).join(';')),
  ];
  return BOM + lines.join('\r\n') + '\r\n';
}

/** Separador mais frequente (fora de aspas) na primeira linha que não é instrução. */
function detectDelimiter(text: string): string {
  for (const line of text.split(/\r?\n/, MAX_ROWS)) {
    if (line.trim() === '' || line.startsWith('#') || line.startsWith('"#')) continue;
    const counts = [';', ',', '\t'].map((d) => [d, line.split(d).length] as const);
    return counts.reduce((best, c) => (c[1] > best[1] ? c : best))[0];
  }
  return ';';
}

interface Parser {
  rows: Cell[][];
  row: Cell[];
  field: string;
  cells: number;
}

function endField(p: Parser): boolean {
  if (p.field.length > MAX_CELL_CHARS || p.row.length >= MAX_COLS || ++p.cells > MAX_CELLS) {
    return false;
  }
  p.row.push(unneutralize(p.field));
  p.field = '';
  return true;
}

function endRow(p: Parser): boolean {
  if (!endField(p) || p.rows.length >= MAX_ROWS) return false;
  p.rows.push(p.row.every((c) => c === '') ? [] : p.row);
  p.row = [];
  return true;
}

interface Scan extends Parser {
  quoted: boolean;
  delimiter: string;
}

/** Trata o caractere em `i`; devolve a posição do próximo, ou -1 se passar dos limites. */
function step(text: string, i: number, p: Scan): number {
  const ch = text[i]!;
  if (p.quoted) {
    if (ch !== '"') p.field += ch;
    else if (text[i + 1] === '"') {
      p.field += '"';
      return i + 2;
    } else p.quoted = false;
    return i + 1;
  }
  if (ch === '"' && p.field === '') p.quoted = true;
  else if (ch === p.delimiter) return endField(p) ? i + 1 : -1;
  else if (ch === '\n' || ch === '\r') {
    const next = ch === '\r' && text[i + 1] === '\n' ? i + 2 : i + 1;
    return endRow(p) ? next : -1;
  } else p.field += ch;
  return i + 1;
}

/** Texto CSV → tabela de textos (sem interpretar números: o `core` aplica as regras de valor). */
export function readCsv(input: string): ReadResult<Cell[][]> {
  if (input.length > MAX_FILE_CHARS) return fail('O arquivo passa de 20 MB.');
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  if (text.includes('\u0000')) return fail('O arquivo não é um CSV em UTF-8.');
  const p: Scan = {
    rows: [],
    row: [],
    field: '',
    cells: 0,
    quoted: false,
    delimiter: detectDelimiter(text),
  };
  for (let i = 0; i < text.length;) {
    i = step(text, i, p);
    if (i < 0) return fail(TOO_BIG);
  }
  if (p.quoted) return fail('O CSV tem aspas sem fechar.');
  if ((p.field !== '' || p.row.length > 0) && !endRow(p)) return fail(TOO_BIG);
  return { ok: true, value: p.rows };
}
