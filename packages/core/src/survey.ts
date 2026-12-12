/**
 * Levantamento de campo (ADR 0004): linhas da planilha-modelo a partir do projeto, leitura da
 * tabela preenchida (entrada não confiável, já extraída do arquivo pelo adaptador) com relatório, e
 * as regras de valor usadas também pela grade de digitação. Medidas em mm.
 */
import { BASES, type Base, type Facade, type Floor, type Project, type Wire } from './model';
import { sortedFloors, sortedWires } from './project';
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
  'Base',
  'Medida (mm)',
  'Data (dd/mm/aaaa)',
  'Observação',
] as const;

export const BASE_LABEL: Record<Base, string> = { alvenaria: 'Alvenaria', estrutura: 'Estrutura' };

export const SURVEY_INSTRUCTIONS = [
  'Planilha de levantamento do Fassad: uma linha por ponto (arame × pavimento × base).',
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

export interface PointKey {
  fachadaId: string;
  arameId: string;
  pavimentoId: string;
  base: Base;
}

export const pointKey = (k: PointKey) => `${k.fachadaId}:${k.pavimentoId}:${k.arameId}:${k.base}`;

const ID = '[A-Za-z0-9_-]{1,64}';
const MAX_KEY_CHARS = 200;
const KEY = new RegExp(`^(${ID}):(${ID}):(${ID}):(${BASES.join('|')})$`);

// ---------------------------------------------------------------- emissão

const toM = (mm: number) => Math.round(mm / 10) / 100;

/** Linhas da planilha-modelo: cabeçalho e uma linha por ponto, com o que já foi medido. */
export function surveyTable(project: Project): Cell[][] {
  const rows: Cell[][] = [[...SURVEY_HEADER]];
  for (const f of project.fachadas) {
    const points = new Map(f.pontos.map((pt) => [pointKey({ ...pt, fachadaId: f.id }), pt]));
    for (const wire of sortedWires(f)) {
      for (const floor of sortedFloors(f)) {
        for (const base of BASES) {
          const key = pointKey({ fachadaId: f.id, arameId: wire.id, pavimentoId: floor.id, base });
          const pt = points.get(key);
          rows.push([
            key,
            f.nome,
            floor.nome,
            toM(floor.cotaMm),
            wire.rotulo,
            toM(wire.xMm),
            BASE_LABEL[base],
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

export interface SurveyUpdate extends PointKey {
  medidaMm: number;
  /** null = manter a data existente. */
  data: string | null;
  /** null = manter a observação existente. */
  observacao: string | null;
}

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
    base: Base;
    antes: number;
    depois: number;
  }[];
  /** Pontos (arame × pavimento × base) que continuam sem medida depois de aplicar a planilha. */
  missing: number;
}

export type SurveyRead =
  { ok: true; updates: SurveyUpdate[]; report: SurveyReport } | { ok: false; error: string };

type Column =
  'key' | 'facade' | 'floor' | 'level' | 'wire' | 'position' | 'base' | 'measure' | 'date' | 'note';
const COLUMN_OF: Record<string, Column> = {
  'chave (não altere)': 'key',
  fachada: 'facade',
  pavimento: 'floor',
  'cota do piso (m)': 'level',
  arame: 'wire',
  'posição do arame (m)': 'position',
  base: 'base',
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
        for (const base of BASES) {
          const key = pointKey({
            fachadaId: facade.id,
            arameId: wire.id,
            pavimentoId: floor.id,
            base,
          });
          out.set(key, { facade, floor, wire, base, current: measures.get(key) ?? null });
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
    cellText(at('base')) === BASE_LABEL[base];
  if (!same) {
    return {
      kind: 'error',
      motivo:
        'A linha não confere com o projeto (fachada, pavimento, arame ou base mudou); emita uma planilha nova.',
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

/** Cota ou posição da planilha (m, número ou texto com vírgula) confere com o projeto (± 0,005 m). */
function sameMeters(cell: Cell, mm: number): boolean {
  const text = typeof cell === 'number' ? String(cell) : cellText(cell);
  if (!/^-?\d{1,4}(?:[.,]\d{1,3})?$/.test(text)) return false;
  return Math.abs(Number(text.replace(',', '.')) * 1000 - mm) <= 5;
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
            base: t.base,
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

/** Aplica as medidas aceitas (cria o ponto se não existir). Datas e observações vazias mantêm as atuais. */
export function applySurvey(
  project: Project,
  updates: readonly SurveyUpdate[],
  now: Date,
): Project {
  if (updates.length === 0) return project;
  const byFacade = new Map<string, SurveyUpdate[]>();
  for (const u of updates) {
    const list = byFacade.get(u.fachadaId);
    if (list) list.push(u);
    else byFacade.set(u.fachadaId, [u]);
  }
  return {
    ...project,
    atualizadoEm: now.toISOString(),
    fachadas: project.fachadas.map((f) => {
      const list = byFacade.get(f.id);
      return list ? applyToFacade(f, list) : f;
    }),
  };
}

/** Aplica as atualizações de uma fachada de uma vez: índice por chave e uma só cópia (linear). */
function applyToFacade(f: Facade, list: readonly SurveyUpdate[]): Facade {
  const pontos = [...f.pontos];
  const index = new Map<string, number>();
  pontos.forEach((pt, i) => index.set(pointKey({ ...pt, fachadaId: f.id }), i));
  for (const u of list) {
    const key = pointKey(u);
    const i = index.get(key);
    const old = i === undefined ? null : pontos[i]!;
    const point = {
      arameId: u.arameId,
      pavimentoId: u.pavimentoId,
      base: u.base,
      medidaMm: u.medidaMm,
      data: u.data ?? old?.data ?? null,
      observacao: u.observacao ?? old?.observacao ?? '',
    };
    if (i === undefined) index.set(key, pontos.push(point) - 1);
    else pontos[i] = point;
  }
  return { ...f, pontos };
}

/** Pontos arame × pavimento × base sem medida (ausentes ou com medida vazia). */
export function missingPoints(project: Pick<Project, 'fachadas'>): number {
  let missing = 0;
  for (const f of project.fachadas) {
    const measured = new Set(
      f.pontos
        .filter((pt) => pt.medidaMm !== null)
        .map((pt) => pointKey({ ...pt, fachadaId: f.id })),
    );
    for (const wire of f.arames) {
      for (const floor of f.pavimentos) {
        for (const base of BASES) {
          const key = pointKey({ fachadaId: f.id, arameId: wire.id, pavimentoId: floor.id, base });
          if (!measured.has(key)) missing++;
        }
      }
    }
  }
  return missing;
}

/**
 * Grava (ou apaga, com `null`) a medida de um ponto, como na grade de digitação. Medida nova recebe
 * a data do dia; apagar mantém o ponto com medida vazia (lacuna no mapa, nunca zero).
 */
export function setMeasure(
  f: Facade,
  key: Omit<PointKey, 'fachadaId'>,
  medidaMm: number | null,
  today: string,
): Facade {
  const i = f.pontos.findIndex(
    (pt) =>
      pt.arameId === key.arameId && pt.pavimentoId === key.pavimentoId && pt.base === key.base,
  );
  const old = i >= 0 ? f.pontos[i]! : null;
  if (!old && medidaMm === null) return f;
  const point = {
    arameId: key.arameId,
    pavimentoId: key.pavimentoId,
    base: key.base,
    medidaMm,
    data: medidaMm === null ? (old?.data ?? null) : today,
    observacao: old?.observacao ?? '',
  };
  const pontos = [...f.pontos];
  if (i >= 0) pontos[i] = point;
  else pontos.push(point);
  return { ...f, pontos };
}
