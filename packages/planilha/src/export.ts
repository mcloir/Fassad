/**
 * Exportação de tabelas do projeto (Fase 8, ADR 0011), em CSV e XLSX. Toda célula de texto é
 * neutralizada pelos escritores (apóstrofo antes de `=`, `+`, `-`, `@`), então texto de projeto
 * ou de planilha importada nunca vira fórmula. O XLSX não leva autor nem empresa.
 */
import type { Cell } from '@fassad/core';
import { writeCsv } from './csv';
import { writeXlsx } from './xlsx-write';

const widthOf = (header: Cell): number => Math.min(48, Math.max(12, String(header).length + 4));

/** Uma tabela (primeira linha = cabeçalho) como planilha XLSX de uma aba. */
export function tableXlsx(
  sheetName: string,
  table: readonly (readonly Cell[])[],
  now: Date,
): Uint8Array {
  const header = table[0] ?? [];
  return writeXlsx(
    [
      {
        name: sheetName,
        rows: table,
        columns: header.map((h) => ({ width: widthOf(h) })),
        header: true,
      },
    ],
    now,
  );
}

export const tableCsv = (table: readonly (readonly Cell[])[]): string => writeCsv(table);
