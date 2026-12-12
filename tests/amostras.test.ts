/**
 * Amostras de planilha em samples/ (ADR 0004): são exatamente a saída do gerador, sem metadado e sem
 * nome de projeto fora das células. Regenerar: `ATUALIZAR_AMOSTRAS=1 pnpm test`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { readSurveyTable, syntheticProject } from '../packages/core/src';
import { readCsv } from '../packages/planilha/src/csv';
import {
  SAMPLE_DAY,
  sampleSurveyCsv,
  sampleSurveyWithErrors,
  sampleSurveyXlsx,
} from '../packages/planilha/src/samples';

describe('amostras de samples/', () => {
  const dir = new URL('../samples/', import.meta.url);
  const update = process.env.ATUALIZAR_AMOSTRAS === '1';

  function same(name: string, bytes: Uint8Array) {
    const path = new URL(name, dir);
    if (update) writeFileSync(path, bytes);
    expect(new Uint8Array(readFileSync(path))).toEqual(bytes);
  }

  it('CSV, XLSX e CSV com erros são exatamente a saída do gerador', () => {
    same('levantamento-sintetico.csv', strToU8(sampleSurveyCsv()));
    same('levantamento-sintetico.xlsx', sampleSurveyXlsx());
    same('levantamento-com-erros.csv', strToU8(sampleSurveyWithErrors()));
  });

  it('o XLSX de amostra não leva metadado nem o nome do projeto fora das células', () => {
    const files = unzipSync(
      new Uint8Array(readFileSync(new URL('levantamento-sintetico.xlsx', dir))),
    );
    expect(Object.keys(files).some((f) => f.startsWith('docProps'))).toBe(false);
    const structure = ['xl/workbook.xml', '[Content_Types].xml', '_rels/.rels', 'xl/styles.xml']
      .map((f) => strFromU8(files[f]!))
      .join('');
    expect(structure).not.toContain('Edifício');
  });

  it('a amostra com erros produz o relatório esperado', () => {
    const csv = readCsv(
      strFromU8(new Uint8Array(readFileSync(new URL('levantamento-com-erros.csv', dir)))),
    );
    if (!csv.ok) throw new Error(csv.error);
    const r = readSurveyTable(syntheticProject({ id: 'exemplo', now: SAMPLE_DAY }), csv.value);
    expect(r.ok && [r.report.accepted, r.report.blank, r.report.rejectedTotal]).toEqual([2, 1, 6]);
  });
});
