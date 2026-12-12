/**
 * Regras de valor do levantamento (ADR 0004): medida, data e observação, lidas da planilha ou da
 * grade de digitação. Entrada não confiável; medidas em mm.
 */
import { MAX_MEDIDA_MM, noteSchema } from './model';

/** Célula vinda do adaptador: texto, número (só XLSX) ou vazia. */
export type Cell = string | number | null;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const MEASURE_TEXT = /^\d{1,5}(?:[.,]\d{1,2})?$/;

/**
 * Medida digitada ou lida da planilha: número, ou texto com no máximo um separador decimal
 * (vírgula ou ponto) e 1 ou 2 casas. `1.400` é recusado por ambíguo. Vazio = sem medida (`null`).
 */
export function parseMeasure(cell: Cell, ceilingMm: number | null = null): Parsed<number | null> {
  if (cell === null || (typeof cell === 'string' && cell.trim() === '')) {
    return { ok: true, value: null };
  }
  let value: number;
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell) || Object.is(cell, -0)) {
      return { ok: false, error: 'Medida inválida.' };
    }
    value = Math.round(cell * 100) / 100;
  } else {
    const text = cell.trim();
    if (!MEASURE_TEXT.test(text)) {
      return {
        ok: false,
        error: 'Medida inválida: use vírgula para decimais, sem ponto de milhar (ex.: 142,5).',
      };
    }
    value = Number(text.replace(',', '.'));
  }
  if (value < 0 || value > MAX_MEDIDA_MM) {
    return { ok: false, error: 'Medida fora da faixa (0 a 10.000 mm).' };
  }
  if (ceilingMm !== null && value > ceilingMm) {
    const limit = ceilingMm.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    return {
      ok: false,
      error: `Medida acima do máximo plausível do perfil (${limit} mm). Se estiver certa, aumente o limite no perfil.`,
    };
  }
  return { ok: true, value };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

function isoIfValid(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  const ok =
    y >= 1900 &&
    y <= MAX_YEAR &&
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d;
  return ok ? `${pad(y, 4)}-${pad(m)}-${pad(d)}` : null;
}

/** Faixa de datas aceita: 1º/3/1900 (série 61, depois do falso 29/2/1900 do Excel) a 31/12/2100. */
const MAX_YEAR = 2100;
const MIN_EXCEL_SERIAL = 61;
const MAX_EXCEL_SERIAL = 73_415;

/**
 * Data da planilha: `dd/mm/aaaa`, `aaaa-mm-dd` ou número de série do Excel (sistema 1900, a partir
 * de 1º/3/1900). Devolve a data ISO; vazio = `null` (mantém a existente).
 */
export function parseSurveyDate(cell: Cell): Parsed<string | null> {
  const invalid = { ok: false as const, error: 'Data inválida: use dd/mm/aaaa.' };
  if (cell === null || (typeof cell === 'string' && cell.trim() === '')) {
    return { ok: true, value: null };
  }
  if (typeof cell === 'number') {
    if (!Number.isInteger(cell) || cell < MIN_EXCEL_SERIAL || cell > MAX_EXCEL_SERIAL)
      return invalid;
    const date = new Date(Date.UTC(1899, 11, 30) + cell * 86_400_000);
    return { ok: true, value: date.toISOString().slice(0, 10) };
  }
  const text = cell.trim();
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const value = br
    ? isoIfValid(Number(br[3]), Number(br[2]), Number(br[1]))
    : iso
      ? isoIfValid(Number(iso[1]), Number(iso[2]), Number(iso[3]))
      : null;
  return value ? { ok: true, value } : invalid;
}

/** Data ISO → `dd/mm/aaaa` (exibição e planilha). */
export const formatSurveyDate = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Data local do dia, em ISO (a data da medida digitada na grade). */
export const localIsoDate = (now: Date) =>
  `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function parseNote(cell: Cell): Parsed<string | null> {
  const text = cellText(cell);
  if (text === '') return { ok: true, value: null };
  return noteSchema.safeParse(text).success
    ? { ok: true, value: text }
    : {
        ok: false,
        error: 'Observação inválida (até 500 caracteres, sem caracteres de controle).',
      };
}

export function cellText(cell: Cell): string {
  if (cell === null) return '';
  return typeof cell === 'number' ? String(cell) : cell.trim();
}
