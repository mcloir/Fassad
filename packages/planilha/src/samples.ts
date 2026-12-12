/**
 * Amostras sintéticas de planilha (ADR 0004), geradas por código a partir do projeto sintético do
 * `core`: nada aqui vem de projeto real. O teste compara os bytes de `samples/` com esta saída.
 */
import { SURVEY_HEADER, surveyTable, syntheticProject, type Cell } from '@fassad/core';
import { writeCsv } from './csv';
import { surveyCsv, surveyXlsx } from './survey';

/** Dia fixo das amostras (a data dos itens do ZIP). */
export const SAMPLE_DAY = new Date(2026, 10, 22, 12);

const project = () => syntheticProject({ id: 'exemplo', now: SAMPLE_DAY });

export const sampleSurveyCsv = () => surveyCsv(project());
export const sampleSurveyXlsx = () => surveyXlsx(project(), SAMPLE_DAY);

const col = (name: (typeof SURVEY_HEADER)[number]) => SURVEY_HEADER.indexOf(name);

/** Planilha com defeitos de propósito: uma linha boa, depois um defeito por linha. */
export function sampleSurveyWithErrors(): string {
  const rows = surveyTable(project()).slice(0, 10);
  const edit = (i: number, changes: Partial<Record<(typeof SURVEY_HEADER)[number], Cell>>) => {
    const row = [...rows[i]!];
    for (const [name, value] of Object.entries(changes)) {
      row[col(name as (typeof SURVEY_HEADER)[number])] = value;
    }
    rows[i] = row;
  };
  edit(1, { 'Medida (mm)': '142,5' });
  edit(2, { 'Medida (mm)': '1.400' });
  edit(3, { 'Medida (mm)': '20000' });
  edit(4, { 'Medida (mm)': '140', 'Chave (não altere)': 'zz:yy:xx:alvenaria' });
  edit(5, { 'Medida (mm)': '140', Fachada: 'Outra fachada' });
  edit(6, { 'Medida (mm)': '140', 'Data (dd/mm/aaaa)': '30/02/2026' });
  edit(7, { 'Medida (mm)': '138' });
  rows[8] = [...rows[7]!];
  edit(9, { 'Medida (mm)': '' });
  return writeCsv(rows, ['Amostra sintética com defeitos de propósito, para testes.']);
}
