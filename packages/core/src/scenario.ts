/**
 * Cenários (ADR 0009): plano de acabamento deslocado (t' = t + Δ), áreas de decisão por cenário,
 * lacunas entre o que o levantamento exige e o que o cenário decide, e quantitativos do cenário.
 * Lógica pura; limites e pesos vêm do perfil.
 */
import { MAX_AUTO_AREAS, mergedRuns, runRect } from './areas';
import { decisionKey } from './decision';
import { applyPointCuts } from './point-cuts';
import { meshQuantity, projectBands, type MeshQuantity } from './mesh';
import type { Area, Facade, Project, Scenario, ScenarioFacade } from './model';
import { m2Rounded, round3 as r3 } from './units';
import type { Profile } from './profile';
import { facadeQuantities, type FacadeQuantities } from './quantities';
import {
  buildSurface,
  cellArea,
  columns,
  forEachCellInPolygons,
  KIND,
  rows,
  type Surface,
} from './surface';

/** Entrada do cenário para a fachada, ou undefined (Δ = 0 e sem áreas de decisão). */
export const scenarioEntry = (sc: Scenario, facadeId: string): ScenarioFacade | undefined =>
  sc.fachadas.find((e) => e.fachadaId === facadeId);

/** Δ efetivo de um pavimento: o da fachada somado ao ajuste do pavimento. */
export const effectiveDelta = (entry: ScenarioFacade | undefined, floorId: string): number =>
  entry
    ? entry.deltaMm + (entry.deltasPavimento.find((d) => d.pavimentoId === floorId)?.deltaMm ?? 0)
    : 0;

/**
 * A fachada como o cenário a enxerga: medidas deslocadas pelo Δ (m' = m + Δ, pois t = m − d₀) e as
 * áreas do cenário no lugar das da fachada. Sem cenário (null) é o levantamento, sem mudança.
 */
export function scenarioFacade(f: Facade, sc: Scenario | null): Facade {
  if (!sc) return f;
  const entry = scenarioEntry(sc, f.id);
  const cut = applyPointCuts(
    f,
    entry?.cortesPontos ?? [],
    entry?.pontoCritico && decisionKey(entry.pontoCritico),
  );
  return {
    ...cut,
    areas: entry?.areas ?? [],
    pontos: cut.pontos.map((p) =>
      p.medidaMm === null
        ? p
        : { ...p, medidaMm: p.medidaMm + effectiveDelta(entry, p.pavimentoId) },
    ),
  };
}

export const GAP = {
  ok: 0,
  cutMissing: 1,
  meshMissing: 2,
  outOfRange: 3,
  cutExtra: 4,
  meshExtra: 5,
} as const;
export type GapKind = Exclude<(typeof GAP)[keyof typeof GAP], 0>;
export const GAP_KINDS = [1, 2, 3, 4, 5] as const satisfies readonly GapKind[];

export interface GapRegion {
  kind: GapKind;
  poligono: Array<{ xMm: number; yMm: number }>;
  areaM2: number;
}

export interface Gaps {
  mask: Uint8Array;
  /** Área (m²) de cada tipo de lacuna, ao centésimo. */
  areaM2: Record<GapKind, number>;
  /** Regiões retangulares, maiores primeiro (no máximo MAX_AUTO_AREAS). */
  regions: GapRegion[];
  truncated: boolean;
}

type Poly = Area['poligono'];

function paint(s: Surface, polys: Poly[]): Uint8Array {
  const out = new Uint8Array(columns(s) * rows(s));
  forEachCellInPolygons(s, polys, (i) => void (out[i] = 1));
  return out;
}

/**
 * Lacunas do cenário: por célula com dado, a exigência pela espessura (corte, tela, fora do
 * admissível) contra o que as áreas do cenário decidem; e o que está marcado sem exigência (sobra).
 */
export function findGaps(f: Facade, s: Surface, profile: Profile): Gaps {
  const drawn = (tipo: Area['tipo']) =>
    f.areas.filter((a) => a.tipo === tipo).map((a) => a.poligono);
  const cutDecided = paint(s, drawn('corte'));
  const meshDrawn = paint(s, drawn('tela'));
  const meshProject = paint(s, [
    ...f.zonasTela.map((z) => z.poligono),
    ...projectBands(f, profile),
  ]);
  const mask = new Uint8Array(s.kind.length);
  const nx = columns(s);
  const sums = new Float64Array(6);
  for (let i = 0; i < mask.length; i++) {
    const k = s.kind[i]!;
    if (k === KIND.opening || k === KIND.noData) continue;
    let g: number = GAP.ok;
    if (k === KIND.cut) g = cutDecided[i] ? g : GAP.cutMissing;
    else if (k === KIND.mesh) g = meshDrawn[i] || meshProject[i] ? g : GAP.meshMissing;
    else if (k === KIND.out) g = GAP.outOfRange;
    if (g === GAP.ok) {
      if (cutDecided[i] && k !== KIND.cut) g = GAP.cutExtra;
      else if (meshDrawn[i] && !meshProject[i] && k !== KIND.mesh) g = GAP.meshExtra;
    }
    if (g === GAP.ok) continue;
    mask[i] = g;
    const r = Math.floor(i / nx);
    const c = i - r * nx;
    sums[g]! += cellArea(s, r, c);
  }
  const m2 = m2Rounded;
  const runs = mergedRuns(mask, nx, rows(s), (k) => k !== GAP.ok);
  const all = runs.map((run): GapRegion => ({ kind: run.kind as GapKind, ...runRect(s, run) }));
  all.sort((a, b) => b.areaM2 - a.areaM2);
  return {
    mask,
    areaM2: { 1: m2(sums[1]!), 2: m2(sums[2]!), 3: m2(sums[3]!), 4: m2(sums[4]!), 5: m2(sums[5]!) },
    regions: all.slice(0, MAX_AUTO_AREAS),
    truncated: all.length > MAX_AUTO_AREAS,
  };
}

export interface ScenarioEvaluation {
  facade: Facade;
  surface: Surface;
  q: FacadeQuantities;
  mesh: MeshQuantity;
  gaps: Gaps;
}

/** Avalia uma fachada num cenário (null = levantamento): superfície, quantitativos e lacunas. */
export function evaluateFacade(
  f: Facade,
  sc: Scenario | null,
  profile: Profile,
  cellCap?: number,
): ScenarioEvaluation {
  const facade = scenarioFacade(f, sc);
  const surface = buildSurface(facade, profile, cellCap);
  return {
    facade,
    surface,
    q: facadeQuantities(facade, surface),
    mesh: meshQuantity(facade, surface, profile),
    gaps: findGaps(facade, surface, profile),
  };
}

export interface QuantityDiff {
  key: 'mortarM3' | 'cutM2' | 'cutVolumeM3' | 'meshLiquidM2' | 'outM2' | 'infeasibleM2';
  a: number;
  b: number;
  /** a − b, arredondado como os quantitativos (soma de valores já arredondados). */
  diff: number;
}

/** Diferença de quantitativos entre dois lados (a − b). */
export function compareQuantities(a: ScenarioEvaluation, b: ScenarioEvaluation): QuantityDiff[] {
  const pick = (e: ScenarioEvaluation): Record<QuantityDiff['key'], number> => ({
    mortarM3: e.q.mortarM3,
    cutM2: e.q.cutM2,
    cutVolumeM3: e.q.cutVolumeM3,
    meshLiquidM2: e.mesh.liquidaM2,
    outM2: e.q.outM2,
    infeasibleM2: e.q.infeasibleM2,
  });
  const [pa, pb] = [pick(a), pick(b)];
  return (Object.keys(pa) as QuantityDiff['key'][]).map((key) => ({
    key,
    a: pa[key],
    b: pb[key],
    diff: r3(pa[key] - pb[key]),
  }));
}

export interface ThicknessDiff {
  /** t(a) − t(b) por célula (NaN onde algum lado não tem dado ou é vão). */
  dt: Float64Array;
  /** Maior |diferença| em mm. */
  maxAbsMm: number;
  /** Área (m²) onde a classe muda de um lado para o outro. */
  classChangedM2: number;
}

/** Mapa de diferenças de espessura; null se as malhas diferem (nunca ocorre na mesma fachada). */
export function thicknessDiff(a: Surface, b: Surface): ThicknessDiff | null {
  if (a.t.length !== b.t.length || a.xs.length !== b.xs.length) return null;
  const nx = columns(a);
  const dt = new Float64Array(a.t.length).fill(Number.NaN);
  let max = 0;
  let changed = 0;
  for (let i = 0; i < dt.length; i++) {
    const d = a.t[i]! - b.t[i]!;
    if (!Number.isFinite(d)) continue;
    dt[i] = d;
    max = Math.max(max, Math.abs(d));
    if (a.kind[i] !== b.kind[i]) {
      const r = Math.floor(i / nx);
      const c = i - r * nx;
      changed += cellArea(a, r, c);
    }
  }
  return { dt, maxAbsMm: max, classChangedM2: m2Rounded(changed) };
}

/** Projeto sem o cenário (por id): operações puras sobre a lista de cenários. */
export function newScenario(
  project: Project,
  input: { id: string; nome: string; origem?: Scenario['origem'] },
): Scenario {
  return {
    id: input.id,
    nome: input.nome,
    observacao: '',
    origem: input.origem ?? 'levantamento',
    fachadas: project.fachadas.map((f) => ({
      fachadaId: f.id,
      deltaMm: 0,
      deltasPavimento: [],
      areas: f.areas.map((a) => ({ ...a, poligono: a.poligono.map((p) => ({ ...p })) })),
    })),
  };
}

/** Cópia profunda de um cenário com novo id e nome. */
export function duplicateScenario(sc: Scenario, input: { id: string; nome: string }): Scenario {
  const fachadas = sc.fachadas.map((e) => ({
    ...e,
    deltasPavimento: e.deltasPavimento.map((d) => ({ ...d })),
    areas: e.areas.map((a) => ({ ...a, poligono: a.poligono.map((p) => ({ ...p })) })),
  }));
  return { ...sc, id: input.id, nome: input.nome, origem: 'duplicado', fachadas };
}

/** Troca a entrada de uma fachada no cenário (cria se não existir). */
export function putScenarioFacade(sc: Scenario, entry: ScenarioFacade): Scenario {
  const has = sc.fachadas.some((e) => e.fachadaId === entry.fachadaId);
  return {
    ...sc,
    fachadas: has
      ? sc.fachadas.map((e) => (e.fachadaId === entry.fachadaId ? entry : e))
      : [...sc.fachadas, entry],
  };
}

/** Entrada da fachada no cenário, ou uma padrão (Δ 0, sem áreas) para editar. */
export const entryOrDefault = (sc: Scenario, facadeId: string): ScenarioFacade =>
  scenarioEntry(sc, facadeId) ?? {
    fachadaId: facadeId,
    deltaMm: 0,
    deltasPavimento: [],
    areas: [],
  };
