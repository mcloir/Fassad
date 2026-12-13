/**
 * Levantamento de campo (ADR 0004): linhas da planilha-modelo a partir do projeto, leitura da
 * tabela preenchida (entrada não confiável, já extraída do arquivo pelo adaptador) com relatório, e
 * as regras de valor usadas também pela grade de digitação. Medidas em mm.
 */
import { type Base, type Facade, type Floor, type Project, type Wire } from './model';
import { surveyPointsFor } from './measurement-points';
import { sortedFloors, sortedWires } from './project';
import { applySurvey, missingPoints, pointKey, type SurveyUpdate } from './survey-apply';
import {
  cellText,
  formatSurveyDate,
  localIsoDate,
  parseMeasure,
  parseNote,
  parseSurveyDate,
  type Cell,
} from './survey-values';
export {
  applySurvey,
  missingPoints,
  pointKey,
  setMeasure,
  type PointKey,
  type SurveyUpdate,
} from './survey-apply';
export {
  formatSurveyDate,
  localIsoDate,
  parseMeasure,
  parseSurveyDate,
  type Cell,
  type Parsed,
} from './survey-values';

export const SURVEY_HEADER = [
  'Chave (não altere)',
  'Fachada',
  'Pavimento',
  'Cota do piso (m)',
  'Arame',
  'Posição do arame (m)',
  'Ponto de medição',
  'Cota do ponto (mm)',
  'Medida (mm)',
  'Data (dd/mm/aaaa)',
  'Observação',
] as const;

export const SURVEY_INSTRUCTIONS = [
  'Planilha de levantamento do Fassad: uma linha por ponto (arame × pavimento × ponto de medição).',
  'Preencha só as colunas Medida (mm), Data (dd/mm/aaaa) e Observação.',
  'Medida: distância do arame até a base, em milímetros. Use vírgula para decimais, sem ponto de milhar (ex.: 142,5).',
  'Medida em branco: a linha é ignorada e o ponto fica como está no projeto.',
  'Não altere a coluna Chave nem os nomes: linhas que não conferem com o projeto são recusadas.',
  'Depois de preencher, importe a planilha no projeto; nada é gravado sem a sua confirmação.',
] as const;

/** Até quantas linhas recusadas o relatório lista (o total vem à parte). */
export const MAX_REPORTED = 200;
/** Até qual linha procurar o cabeçalho (as instruções do CSV vêm antes dele). */
const HEADER_SEARCH_ROWS = 50;

const ID = '[A-Za-z0-9_-]{1,64}';
const MAX_KEY_CHARS = 200;
const KEY = new RegExp(`^(${ID}):(${ID}):(${ID}):(${ID})$`);

// ---------------------------------------------------------------- emissão

const toM = (mm: number) => Math.round(mm / 10) / 100;

/** Linhas da planilha-modelo: cabeçalho e uma linha por ponto, com o que já foi medido. */
export function surveyTable(project: Project): Cell[][] {
  const rows: Cell[][] = [[...SURVEY_HEADER]];
  for (const f of project.fachadas) {
    const points = new Map(f.pontos.map((pt) => [pointKey({ ...pt, fachadaId: f.id }), pt]));
    for (const wire of sortedWires(f)) {
      for (const floor of sortedFloors(f)) {
        for (const pm of surveyPointsFor(f.pontosMedicao, floor)) {
          const base = pm.id;
          const key = pointKey({ fachadaId: f.id, arameId: wire.id, pavimentoId: floor.id, base });
          const pt = points.get(key);
          rows.push([
            key,
            f.nome,
            floor.nome,
            toM(floor.cotaMm),
            wire.rotulo,
            toM(wire.xMm),
            pm.nome,
            pm.alturaMm ?? '',
            pt?.medidaMm ?? null,
            pt?.data ? formatSurveyDate(pt.data) : '',
            pt?.observacao ?? '',
          ]);
        }
      }
    }
  }
  return rows;
}

/** Nome neutro do arquivo emitido (sem nome de projeto nem de obra). */
export const surveyFileName = (ext: 'xlsx' | 'csv', now: Date) =>
  `fassad-levantamento-${localIsoDate(now)}.${ext}`;

// ---------------------------------------------------------------- importação

export interface SurveyReport {
  accepted: number;
  /** Menor e maior medida (mm) entre as linhas aceitas; null sem nenhuma. Extremos ficam visíveis. */
  minMm: number | null;
  maxMm: number | null;
  /** Linhas aceitas com medida zero (arame encostado no substrato: confira antes de gravar). */
  zeros: number;
  blank: number;
  rejectedTotal: number;
  /** Até `MAX_REPORTED` linhas recusadas, com o número da linha na planilha. */
  rejected: { linha: number; motivo: string }[];
  /** Pontos já medidos cuja medida vai mudar (nomes vindos do projeto, nunca do arquivo). */
  /** Dentre as aceitas: pontos sem medida antes, valor diferente do gravado, valor igual. */
  added: number;
  unchanged: number;
  /** Pontos do projeto cuja chave não aparece em nenhuma linha da planilha (planilha desatualizada?). */
  notListed: number;
  overwrittenTotal: number;
  overwritten: {
    fachada: string;
    pavimento: string;
    arame: string;
    /** Nome do ponto de medição. */
    ponto: string;
    antes: number;
    depois: number;
  }[];
  /** Pontos (arame × pavimento × ponto de medição) que continuam sem medida depois de aplicar a planilha. */
  missing: number;
}

export type SurveyRead =
  { ok: true; updates: SurveyUpdate[]; report: SurveyReport } | { ok: false; error: string };

type Column =
  | 'key'
  | 'facade'
  | 'floor'
  | 'level'
  | 'wire'
  | 'position'
  | 'base'
  | 'pointLevel'
  | 'measure'
  | 'date'
  | 'note';
const COLUMN_OF: Record<string, Column> = {
  'chave (não altere)': 'key',
  fachada: 'facade',
  pavimento: 'floor',
  'cota do piso (m)': 'level',
  arame: 'wire',
  'posição do arame (m)': 'position',
  base: 'base',
  'ponto de medição': 'base',
  'cota do ponto (mm)': 'pointLevel',
  'medida (mm)': 'measure',
  'data (dd/mm/aaaa)': 'date',
  observação: 'note',
};
const REQUIRED: Column[] = [
  'key',
  'facade',
  'floor',
  'level',
  'wire',
  'position',
  'base',
  'measure',
];

function findHeader(table: Cell[][]): { row: number; cols: Map<Column, number> } | null {
  const limit = Math.min(table.length, HEADER_SEARCH_ROWS);
  for (let r = 0; r < limit; r++) {
    const cols = new Map<Column, number>();
    table[r]!.forEach((cell, c) => {
      const col = COLUMN_OF[cellText(cell).toLocaleLowerCase('pt-BR')];
      if (col && !cols.has(col)) cols.set(col, c);
    });
    if (REQUIRED.every((c) => cols.has(c))) return { row: r, cols };
  }
  return null;
}

interface Target {
  facade: Facade;
  floor: Floor;
  wire: Wire;
  base: Base;
  /** Nome e cota (mm) do ponto de medição; cota null no modo legado. */
  pointName: string;
  pointLevelMm: number | null;
  /** Medida atual do ponto (null = sem medida). */
  current: number | null;
}

function targetsOf(project: Project): Map<string, Target> {
  const out = new Map<string, Target>();
  for (const facade of project.fachadas) {
    const measures = new Map(
      facade.pontos.map((pt) => [pointKey({ ...pt, fachadaId: facade.id }), pt.medidaMm]),
    );
    for (const wire of facade.arames) {
      for (const floor of facade.pavimentos) {
        for (const pm of surveyPointsFor(facade.pontosMedicao, floor)) {
          const base = pm.id;
          const key = pointKey({
            fachadaId: facade.id,
            arameId: wire.id,
            pavimentoId: floor.id,
            base,
          });
          out.set(key, {
            facade,
            floor,
            wire,
            base,
            pointName: pm.nome,
            pointLevelMm: pm.alturaMm,
            current: measures.get(key) ?? null,
          });
        }
      }
    }
  }
  return out;
}

type RowResult =
  { kind: 'blank' } | { kind: 'ok'; update: SurveyUpdate } | { kind: 'error'; motivo: string };

function readRow(
  row: Cell[],
  cols: Map<Column, number>,
  targets: Map<string, Target>,
  ceilingMm: number | null,
): RowResult {
  const at = (c: Column) => {
    const i = cols.get(c);
    return i === undefined ? null : (row[i] ?? null);
  };
  // Linha sem medida não muda nada: conta como em branco, sem conferir o resto.
  const rawMeasure = at('measure');
  if (cellText(rawMeasure) === '') return { kind: 'blank' };
  const keyText = cellText(at('key'));
  const match = keyText.length <= MAX_KEY_CHARS ? KEY.exec(keyText) : null;
  if (!match) return { kind: 'error', motivo: 'Chave ausente ou em formato inválido.' };
  const target = targets.get(match[0]);
  if (!target) return { kind: 'error', motivo: 'Chave não encontrada neste projeto.' };
  const base = match[4] as Base;
  const same =
    cellText(at('facade')) === target.facade.nome &&
    cellText(at('floor')) === target.floor.nome &&
    sameMeters(at('level'), target.floor.cotaMm) &&
    cellText(at('wire')) === target.wire.rotulo &&
    sameMeters(at('position'), target.wire.xMm) &&
    cellText(at('base')) === target.pointName &&
    sameLevel(at('pointLevel'), target.pointLevelMm);
  if (!same) {
    return {
      kind: 'error',
      motivo:
        'A linha não confere com o projeto (fachada, pavimento, arame ou ponto de medição mudou); emita uma planilha nova.',
    };
  }
  const measure = parseMeasure(rawMeasure, ceilingMm);
  if (!measure.ok) return { kind: 'error', motivo: measure.error };
  if (measure.value === null) return { kind: 'blank' };
  const date = parseSurveyDate(at('date'));
  if (!date.ok) return { kind: 'error', motivo: date.error };
  const note = parseNote(at('note'));
  if (!note.ok) return { kind: 'error', motivo: note.error };
  return {
    kind: 'ok',
    update: {
      fachadaId: match[1]!,
      pavimentoId: match[2]!,
      arameId: match[3]!,
      base,
      medidaMm: measure.value,
      data: date.value,
      observacao: note.value,
    },
  };
}

/** Tolerância (mm) para a planilha conferir cota e posição com o projeto: arredondamento ao centímetro. */
const SAME_METERS_TOL_MM = 5;

/** Tolerância (mm) da cota do ponto de medição na planilha (ADR 0021). */
const SAME_LEVEL_TOL_MM = 0.5;

/** Cota do ponto na planilha (mm) confere com o projeto; legado (null) exige a célula vazia ou ausente. */
function sameLevel(cell: Cell, mm: number | null): boolean {
  const text = typeof cell === 'number' ? String(cell) : cellText(cell);
  if (mm === null) return text === '';
  if (!/^\d{1,5}(?:[.,]\d{1,3})?$/.test(text)) return false;
  return Math.abs(Number(text.replace(',', '.')) - mm) <= SAME_LEVEL_TOL_MM + 1e-9;
}

/** Cota ou posição da planilha (m, número ou texto com vírgula) confere com o projeto (± 0,005 m). */
function sameMeters(cell: Cell, mm: number): boolean {
  const text = typeof cell === 'number' ? String(cell) : cellText(cell);
  if (!/^-?\d{1,4}(?:[.,]\d{1,3})?$/.test(text)) return false;
  return Math.abs(Number(text.replace(',', '.')) * 1000 - mm) <= SAME_METERS_TOL_MM;
}

const isEmptyRow = (row: Cell[]) => row.every((c) => cellText(c) === '');

/**
 * Lê a tabela preenchida contra o projeto. Não altera nada: devolve as atualizações aceitas e o
 * relatório; quem chama mostra a conferência e só grava com `applySurvey` depois da confirmação.
 */
export function readSurveyTable(project: Project, table: Cell[][]): SurveyRead {
  const header = findHeader(table);
  if (!header) {
    return {
      ok: false,
      error: 'Não encontrei o cabeçalho da planilha do Fassad (coluna "Chave (não altere)").',
    };
  }
  const targets = targetsOf(project);
  const seen = new Set<string>();
  const listed = new Set<string>();
  const updates: SurveyUpdate[] = [];
  const report: SurveyReport = {
    accepted: 0,
    minMm: null,
    maxMm: null,
    zeros: 0,
    blank: 0,
    rejectedTotal: 0,
    rejected: [],
    added: 0,
    unchanged: 0,
    notListed: 0,
    overwrittenTotal: 0,
    overwritten: [],
    missing: 0,
  };
  const reject = (linha: number, motivo: string) => {
    report.rejectedTotal++;
    if (report.rejected.length < MAX_REPORTED) report.rejected.push({ linha, motivo });
  };
  for (let r = header.row + 1; r < table.length; r++) {
    const row = table[r]!;
    if (isEmptyRow(row)) continue;
    const result = readRow(row, header.cols, targets, project.perfil.levantamento.medidaMaximaMm);
    const keyCell = header.cols.get('key');
    const keyText = keyCell === undefined ? '' : cellText(row[keyCell] ?? null);
    if (targets.has(keyText)) listed.add(keyText);
    if (result.kind === 'blank') {
      report.blank++;
    } else if (result.kind === 'error') {
      reject(r + 1, result.motivo);
    } else {
      const key = pointKey(result.update);
      if (seen.has(key)) {
        reject(r + 1, 'Chave repetida na planilha: vale a primeira linha.');
        continue;
      }
      seen.add(key);
      updates.push(result.update);
      report.accepted++;
      const m = result.update.medidaMm;
      report.minMm = report.minMm === null ? m : Math.min(report.minMm, m);
      report.maxMm = report.maxMm === null ? m : Math.max(report.maxMm, m);
      if (m === 0) report.zeros++;
      const t = targets.get(key)!;
      if (t.current === null) report.added++;
      else if (t.current === result.update.medidaMm) report.unchanged++;
      else {
        report.overwrittenTotal++;
        if (report.overwritten.length < MAX_REPORTED) {
          report.overwritten.push({
            fachada: t.facade.nome,
            pavimento: t.floor.nome,
            arame: t.wire.rotulo,
            ponto: t.pointName,
            antes: t.current,
            depois: result.update.medidaMm,
          });
        }
      }
    }
  }
  report.notListed = targets.size - listed.size;
  report.missing = missingPoints(applySurvey(project, updates, new Date(project.atualizadoEm)));
  return { ok: true, updates, report };
}
