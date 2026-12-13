/**
 * Leitura do formulário de campo (ADR 0010): do que foi digitado na conferência às mudanças no
 * projeto. Só números inteiros em mm; texto vazio é "em branco" e nunca vira número. Nada é
 * gravado aqui: devolve as mudanças para a tela confirmar.
 */
import { surveyPointsFor } from './measurement-points';
import type { Base, Facade, Project } from './model';
import { putFacade, sortedWires } from './project';
import { parseMeasure } from './survey-values';
import { applySurvey, type SurveyUpdate } from './survey';
import { MOVE_EPS_MM, planWireDistances } from './wires-plan';

export type DigitsRead = { ok: true; value: number | null } | { ok: false; error: string };

/** Texto das caixas (um dígito por caixa, espaços à esquerda): vazio = em branco; só dígitos. */
export function parseDigits(text: string, maxDigits: number): DigitsRead {
  const clean = text.replace(/\s+/g, '');
  if (clean === '') return { ok: true, value: null };
  if (!/^\d+$/.test(clean)) return { ok: false, error: 'Use só dígitos, sem vírgula nem sinal.' };
  if (clean.length > maxDigits) return { ok: false, error: `No máximo ${maxDigits} dígitos.` };
  return { ok: true, value: Number(clean) };
}

export type RowStatus = 'branco' | 'nova' | 'alterada' | 'igual' | 'invalida';

export interface FormEntry {
  /** `d:<arame>` ou `m:<arame>:<pavimento>:<base>`, como no layout do formulário. */
  key: string;
  /** Valor digitado (ou lido); null = em branco. */
  valueMm: number | null;
}

export interface FormChanges {
  measures: SurveyUpdate[];
  distances: Map<string, number | null>;
  /** Contagens por situação, sobre as entradas com valor. */
  counts: { nova: number; alterada: number; igual: number };
  /** Motivos de entradas recusadas (chave desconhecida, medida acima do teto). */
  rejected: string[];
}

type Parsed =
  { kind: 'd'; wireId: string } | { kind: 'm'; wireId: string; floorId: string; base: Base };

function parseKey(key: string): Parsed | null {
  const [t, w, f, b] = key.split(':');
  if (t === 'd' && w && f === undefined) return { kind: 'd', wireId: w };
  if (t === 'm' && w && f && b && /^[A-Za-z0-9_-]{1,64}$/.test(b))
    return { kind: 'm', wireId: w, floorId: f, base: b };
  return null;
}

/** Distância atual de um arame ao anterior (mm), ou null para o primeiro ou desconhecido. */
export function currentGapMm(f: Facade, wireId: string): number | null {
  const wires = sortedWires(f);
  const i = wires.findIndex((w) => w.id === wireId);
  return i > 0 ? wires[i]!.xMm - wires[i - 1]!.xMm : null;
}

/** Medida gravada no ponto (mm), ou null se não há. */
export function currentMeasureMm(
  f: Facade,
  wireId: string,
  floorId: string,
  base: Base,
): number | null {
  return (
    f.pontos.find((p) => p.arameId === wireId && p.pavimentoId === floorId && p.base === base)
      ?.medidaMm ?? null
  );
}

/** Situação de uma entrada frente ao projeto, para a coluna da conferência. */
export function entryStatus(
  f: Facade,
  key: string,
  valueMm: number | null,
  ceilingMm: number | null,
): RowStatus {
  const k = parseKey(key);
  if (!k) return 'invalida';
  if (valueMm === null) return 'branco';
  if (k.kind === 'm') {
    if (!f.arames.some((w) => w.id === k.wireId) || !f.pavimentos.some((p) => p.id === k.floorId))
      return 'invalida';
    const floor = f.pavimentos.find((p) => p.id === k.floorId)!;
    if (!surveyPointsFor(f.pontosMedicao, floor).some((p) => p.id === k.base)) return 'invalida';
    if (!parseMeasure(valueMm, ceilingMm).ok) return 'invalida';
    const cur = currentMeasureMm(f, k.wireId, k.floorId, k.base);
    return cur === null ? 'nova' : cur === valueMm ? 'igual' : 'alterada';
  }
  const cur = currentGapMm(f, k.wireId);
  if (cur === null || valueMm <= 0) return 'invalida';
  return Math.round(cur) === valueMm ? 'igual' : 'alterada';
}

/** Mudanças a gravar a partir das entradas conferidas; entradas em branco e iguais são ignoradas. */
export function formChanges(
  f: Facade,
  entries: readonly FormEntry[],
  ceilingMm: number | null,
): FormChanges {
  const out: FormChanges = {
    measures: [],
    distances: new Map(),
    counts: { nova: 0, alterada: 0, igual: 0 },
    rejected: [],
  };
  for (const e of entries) {
    const status = entryStatus(f, e.key, e.valueMm, ceilingMm);
    if (status === 'branco') continue;
    if (status === 'invalida') {
      out.rejected.push(
        e.key.startsWith('d:')
          ? 'Distância recusada.'
          : 'Medida recusada (acima do teto ou ponto desconhecido).',
      );
      continue;
    }
    out.counts[status]++;
    if (status === 'igual') continue;
    const k = parseKey(e.key)!;
    if (k.kind === 'd') out.distances.set(k.wireId, e.valueMm);
    else
      out.measures.push({
        fachadaId: f.id,
        arameId: k.wireId,
        pavimentoId: k.floorId,
        base: k.base,
        medidaMm: e.valueMm!,
        data: null,
        observacao: null,
      });
  }
  return out;
}

export type FormApply =
  { ok: true; project: Project; movedWires: number } | { ok: false; error: string };

/**
 * Aplica as mudanças numa só passada: posições dos arames pelas distâncias (travado só com
 * `allowLocked`) e medidas. Recusa tudo se as distâncias não fecham (arame fora da largura etc.).
 */
export function applyFormChanges(
  project: Project,
  facadeId: string,
  changes: FormChanges,
  allowLocked: boolean,
  now: Date,
): FormApply {
  const f = project.fachadas.find((x) => x.id === facadeId);
  if (!f) return { ok: false, error: 'A fachada não existe mais neste projeto.' };
  let next = project;
  let moved = 0;
  if (changes.distances.size > 0) {
    const plan = planWireDistances(f, changes.distances, allowLocked);
    if (!plan.ok) return { ok: false, error: plan.error };
    moved = plan.plan.moves.filter((m) => Math.abs(m.toMm - m.fromMm) >= MOVE_EPS_MM).length;
    next = putFacade(next, plan.facade, now);
  }
  return { ok: true, project: applySurvey(next, changes.measures, now), movedWires: moved };
}

/** Arames travados que mudariam de posição com estas distâncias (para a confirmação explícita). */
export function lockedMoves(f: Facade, distances: ReadonlyMap<string, number | null>): number {
  const r = planWireDistances(f, distances, true);
  return r.ok
    ? r.plan.moves.filter((m) => m.locked && Math.abs(m.toMm - m.fromMm) >= MOVE_EPS_MM).length
    : 0;
}
