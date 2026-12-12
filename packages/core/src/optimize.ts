/**
 * Plano de acabamento ótimo (ADR 0009, PROMPT-APP §4.5): o deslocamento Δ (t' = t + Δ) que
 * minimiza o custo configurável, sem espessura acima do máximo total quando possível. É uma
 * sugestão: vira um cenário que o usuário aceita, ajusta ou ignora. Pesos e faixa vêm do perfil.
 */
import { autoAreas } from './areas';
import type { Area, Facade, Project, Scenario, ScenarioFacade } from './model';
import type { Profile } from './profile';
import { scenarioFacade } from './scenario';
import { buildSurface, columns, facadeCellCap, KIND, rows } from './surface';

/** Teto de candidatos de Δ e de operações da varredura (proteção do navegador, não é norma). */
const MAX_CANDIDATES = 400;
const MAX_WORK = 60_000_000;

interface Weights {
  volume: number;
  cut: number;
  mesh: number;
}

interface Cells {
  t: Float64Array;
  /** Área de cada célula em mm². */
  a: Float64Array;
  floor: Int32Array;
}

interface Score {
  cost: number;
  outM2: number;
}

export interface PlaneSuggestion {
  deltaMm: number;
  /** Ajustes por pavimento (só os diferentes de zero), somados ao Δ da fachada. */
  deltasPavimento: Array<{ pavimentoId: string; deltaMm: number }>;
  cost: number;
  /** Área ainda acima do máximo total com o plano sugerido (m²); 0 quando evitável. */
  outM2: number;
  candidates: number;
  warnings: string[];
}

export type Suggestion = { ok: true; value: PlaneSuggestion } | { ok: false; error: string };

function readParams(profile: Profile) {
  const o = profile.otimizacao;
  const missing = [
    [o.pesoVolume, 'peso do volume'],
    [o.pesoCorte, 'peso do corte'],
    [o.pesoTela, 'peso da tela'],
    [o.passoMm, 'passo da varredura'],
    [o.deltaMinMm, 'deslocamento mínimo'],
    [o.deltaMaxMm, 'deslocamento máximo'],
  ]
    .filter(([v]) => v === null)
    .map(([, name]) => name as string);
  if (missing.length > 0) {
    return { error: `Defina no perfil: ${missing.join(', ')}.` } as const;
  }
  const [min, max, step] = [o.deltaMinMm!, o.deltaMaxMm!, o.passoMm!];
  if (min > max) return { error: 'O deslocamento mínimo passa do máximo.' } as const;
  const count = Math.floor((max - min) / step + 1e-9) + 1;
  const span = o.toleranciaPrumoMm === null ? 0 : Math.floor(o.toleranciaPrumoMm / step + 1e-9);
  if (count > MAX_CANDIDATES || 2 * span + 1 > MAX_CANDIDATES) {
    return {
      error: `A varredura teria candidatos demais (máximo ${MAX_CANDIDATES}): aumente o passo ou reduza a faixa e a tolerância de prumo.`,
    } as const;
  }
  const weights: Weights = { volume: o.pesoVolume!, cut: o.pesoCorte!, mesh: o.pesoTela! };
  return { min, max, step, weights, tolerance: o.toleranciaPrumoMm, span } as const;
}

function scoreOf(
  cells: Cells,
  idx: ArrayLike<number>,
  delta: number,
  p: Profile,
  w: Weights,
): Score {
  const { minimaMm, maximaMm, totalMaximaMm } = p.camadas;
  let cost = 0;
  let out = 0;
  for (let k = 0; k < idx.length; k++) {
    const i = idx[k]!;
    const t = cells.t[i]! + delta;
    const area = cells.a[i]!;
    if (t < minimaMm) cost += w.cut * area * 1e-6;
    else if (t > totalMaximaMm) out += area * 1e-6;
    else {
      cost += w.volume * t * area * 1e-9;
      if (t > maximaMm) cost += w.mesh * area * 1e-6;
    }
  }
  return { cost, outM2: out };
}

/** Menor é melhor: sem área acima do máximo, depois menos dela, depois custo, depois |Δ|. */
function better(a: Score & { d: number }, b: (Score & { d: number }) | null): boolean {
  if (!b) return true;
  if (a.outM2 !== b.outM2) return a.outM2 < b.outM2;
  const tie = Math.abs(a.cost - b.cost) <= 1e-9 * Math.max(1, Math.abs(b.cost));
  return tie ? Math.abs(a.d) < Math.abs(b.d) : a.cost < b.cost;
}

function best(cells: Cells, idx: number[], deltas: number[], p: Profile, w: Weights) {
  let top: (Score & { d: number }) | null = null;
  for (const d of deltas) {
    const s = { ...scoreOf(cells, idx, d, p, w), d };
    if (better(s, top)) top = s;
  }
  return top!;
}

function collectCells(f: Facade, profile: Profile, cap: number | undefined) {
  const s = buildSurface(f, profile, cap);
  const nx = columns(s);
  const t: number[] = [];
  const a: number[] = [];
  const floor: number[] = [];
  for (let r = 0; r < rows(s); r++) {
    for (let c = 0; c < nx; c++) {
      const i = r * nx + c;
      if (s.kind[i] === KIND.opening || !Number.isFinite(s.t[i]!)) continue;
      t.push(s.t[i]!);
      a.push((s.xs[c + 1]! - s.xs[c]!) * (s.ys[r + 1]! - s.ys[r]!));
      floor.push(s.rowFloor[r]!);
    }
  }
  return {
    cells: { t: Float64Array.from(t), a: Float64Array.from(a), floor: Int32Array.from(floor) },
    floors: s.floors,
  };
}

/** Orçamento de trabalho compartilhado entre as fachadas de uma sugestão (células × candidatos). */
export interface WorkBudget {
  left: number;
}

/** Índices das células de cada pavimento, num único passe. */
function groupByFloor(cells: Cells, floorCount: number): number[][] {
  const groups: number[][] = Array.from({ length: floorCount }, () => []);
  for (let i = 0; i < cells.floor.length; i++) groups[cells.floor[i]!]?.push(i);
  return groups;
}

type Params = Exclude<ReturnType<typeof readParams>, { error: string }>;

/** Ajuste de cada pavimento dentro da tolerância de prumo, em torno do Δ da fachada. */
function refinePerFloor(
  cells: Cells,
  floors: Facade['pavimentos'],
  topD: number,
  params: Params,
  profile: Profile,
) {
  const { min, max, step, span, weights } = params;
  const perFloor: PlaneSuggestion['deltasPavimento'] = [];
  let cost = 0;
  let outM2 = 0;
  groupByFloor(cells, floors.length).forEach((idx, fi) => {
    if (idx.length === 0) return;
    const local: number[] = [];
    for (let k = -span; k <= span; k++) {
      const d = topD + k * step;
      if (d >= min - 1e-9 && d <= max + 1e-9) local.push(d);
    }
    const r = best(cells, idx, local, profile, weights);
    cost += r.cost;
    outM2 += r.outM2;
    if (r.d !== topD) perFloor.push({ pavimentoId: floors[fi]!.id, deltaMm: r.d - topD });
  });
  return { perFloor, cost, outM2 };
}

/**
 * Sugere o Δ da fachada (e, com tolerância de prumo no perfil, o ajuste de cada pavimento). O
 * `budget` opcional limita o trabalho total de várias fachadas; é debitado a cada sugestão.
 */
export function suggestPlane(
  f: Facade,
  profile: Profile,
  cellCap?: number,
  budget?: WorkBudget,
): Suggestion {
  const params = readParams(profile);
  if ('error' in params) return { ok: false, error: params.error };
  const { cells, floors } = collectCells(f, profile, cellCap);
  const n = cells.t.length;
  if (n === 0) return { ok: false, error: 'A fachada não tem medidas para sugerir um plano.' };
  const { min, step, weights, tolerance, span } = params;
  const count = Math.floor((params.max - min) / step + 1e-9) + 1;
  const work = (count + (tolerance === null ? 0 : 2 * span + 1)) * n;
  if (work > MAX_WORK || (budget && work > budget.left)) {
    return {
      ok: false,
      error: 'A malha é grande demais para a varredura: aumente o passo ou o da malha.',
    };
  }
  if (budget) budget.left -= work;
  const all = Array.from({ length: n }, (_, i) => i);
  const deltas = Array.from({ length: count }, (_, k) => min + k * step);
  const top = best(cells, all, deltas, profile, weights);
  const refined = tolerance === null ? null : refinePerFloor(cells, floors, top.d, params, profile);
  const outM2 = refined ? refined.outM2 : top.outM2;
  const warnings: string[] = [];
  if (outM2 > 0) {
    warnings.push('Nenhum deslocamento da faixa evita toda a espessura acima do máximo total.');
  }
  if (top.d === min || top.d === params.max) {
    warnings.push('O melhor deslocamento está na borda da faixa: amplie a faixa no perfil.');
  }
  return {
    ok: true,
    value: {
      deltaMm: top.d,
      deltasPavimento: refined?.perFloor ?? [],
      cost: refined ? refined.cost : top.cost,
      outM2: Math.round(outM2 * 100) / 100,
      candidates: count,
      warnings,
    },
  };
}

export interface ScenarioSuggestion {
  scenario: Scenario;
  /** Uma nota por fachada: o Δ sugerido ou o motivo de não haver sugestão. */
  notes: Array<{ facadeId: string; text: string; ok: boolean }>;
}

const nameOf = (tipo: Area['tipo']) => (tipo === 'corte' ? 'Corte' : 'Tela');

/** Áreas de corte e tela geradas das regiões automáticas da fachada já deslocada. */
function decisionAreas(
  f: Facade,
  delta: ScenarioFacade,
  profile: Profile,
  cap: number | undefined,
  newId: () => string,
): Area[] {
  const shifted = scenarioFacade(f, {
    id: 'tmp',
    nome: 'tmp',
    observacao: '',
    origem: 'sugestao',
    fachadas: [{ ...delta, areas: [] }],
  });
  const auto = autoAreas(buildSurface(shifted, profile, cap));
  return auto.areas
    .filter((a) => a.tipo !== 'cheia')
    .map((a, i) => ({
      id: newId(),
      nome: `${nameOf(a.tipo)} ${i + 1}`,
      tipo: a.tipo,
      origem: 'automatica' as const,
      travado: false,
      poligono: a.poligono,
    }));
}

/** Cenário de sugestão para todas as fachadas do projeto; erro só se nenhuma fachada tiver sugestão. */
export function suggestScenario(
  project: Project,
  input: { id: string; nome: string; newId: () => string },
): { ok: true; value: ScenarioSuggestion } | { ok: false; error: string } {
  const cap = facadeCellCap(project.fachadas.length);
  const budget: WorkBudget = { left: MAX_WORK };
  const entries: ScenarioFacade[] = [];
  const notes: ScenarioSuggestion['notes'] = [];
  let lastError = 'O projeto não tem fachadas.';
  for (const f of project.fachadas) {
    const r = suggestPlane(f, project.perfil, cap, budget);
    if (!r.ok) {
      lastError = r.error;
      notes.push({ facadeId: f.id, text: r.error, ok: false });
      continue;
    }
    const v = r.value;
    const base = {
      fachadaId: f.id,
      deltaMm: v.deltaMm,
      deltasPavimento: v.deltasPavimento,
      areas: [],
    };
    entries.push({ ...base, areas: decisionAreas(f, base, project.perfil, cap, input.newId) });
    notes.push({
      facadeId: f.id,
      text: [`Δ = ${v.deltaMm} mm`, ...v.warnings].join('. '),
      ok: true,
    });
  }
  if (entries.length === 0) return { ok: false, error: lastError };
  const scenario: Scenario = {
    id: input.id,
    nome: input.nome,
    observacao: '',
    origem: 'sugestao',
    fachadas: entries,
  };
  return { ok: true, value: { scenario, notes } };
}
