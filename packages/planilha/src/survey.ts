/**
 * A planilha de levantamento nos dois formatos (ADR 0004): colunas de chave e nomes bloqueadas,
 * medida, data e observação editáveis, chave oculta no XLSX e instruções na segunda aba.
 */
import {
  SURVEY_HEADER,
  SURVEY_INSTRUCTIONS,
  surveyTable,
  type Cell,
  type Project,
  type ReadResult,
} from '@fassad/core';
import { strFromU8 } from 'fflate';
import { readCsv, writeCsv } from './csv';
import { readXlsx } from './xlsx-read';
import { writeXlsx, type XlsxColumn } from './xlsx-write';

const EDITABLE = new Set<string>(['Medida (mm)', 'Data (dd/mm/aaaa)', 'Observação']);
const WIDTH: Record<string, number> = { 'Chave (não altere)': 40, Observação: 40 };

const COLUMNS: XlsxColumn[] = SURVEY_HEADER.map((h) => ({
  width: WIDTH[h] ?? 16,
  hidden: h === 'Chave (não altere)',
  editable: EDITABLE.has(h),
  text: h === 'Data (dd/mm/aaaa)' || h === 'Observação',
}));

export function surveyXlsx(project: Project, now: Date): Uint8Array {
  return writeXlsx(
    [
      { name: 'Levantamento', rows: surveyTable(project), columns: COLUMNS, header: true },
      {
        name: 'Instruções',
        rows: SURVEY_INSTRUCTIONS.map((line) => [line]),
        columns: [{ width: 110 }],
      },
    ],
    now,
  );
}

export const surveyCsv = (project: Project): string =>
  writeCsv(surveyTable(project), SURVEY_INSTRUCTIONS);

/** Arquivo escolhido pelo usuário → tabela. O tipo vem da extensão, conferida pela assinatura. */
export function readSurveyFile(name: string, bytes: Uint8Array): ReadResult<Cell[][]> {
  const lower = name.toLowerCase();
  const zipSignature = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (lower.endsWith('.xlsx')) {
    return zipSignature ? readXlsx(bytes) : { ok: false, error: 'O arquivo não é um XLSX válido.' };
  }
  if (lower.endsWith('.csv')) {
    if (zipSignature) return { ok: false, error: 'O arquivo não é um CSV.' };
    // Texto inválido em UTF-8 vira U+FFFD na decodificação: recusa em vez de adivinhar.
    const text = strFromU8(bytes);
    if (text.includes('\uFFFD')) return { ok: false, error: 'O arquivo não é um CSV em UTF-8.' };
    return readCsv(text);
  }
  return { ok: false, error: 'Escolha um arquivo .xlsx ou .csv.' };
}
