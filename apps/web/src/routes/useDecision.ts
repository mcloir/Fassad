import { useMemo, useState } from 'react';
import {
  applyPointCuts,
  checkCritical,
  criticalDelta,
  decisionKey,
  decisionPoints,
  nearestMeasuredPoint,
  findProminentPoint,
  type Base,
  type CriticalPointDecision,
  type DecisionPoint,
  type Facade,
  type MeasuredPoint,
  type PointCut,
  type Profile,
  type Project,
  type Scenario,
  type ScenarioFacade,
} from '@fassad/core';
import { decimalToField, parseDecimal } from '../ui/format';
import type { MapPoint } from './MapCanvas';
import type { ValueMode } from './MapMarkers';

/** Ponto crítico em edição: o ponto medido e os dois campos de texto (corte e espessura mínima). */
export interface CriticalDraft {
  point: Pick<MeasuredPoint, 'arameId' | 'pavimentoId' | 'base'>;
  cut: string;
  eMin: string;
}

/** Cortes em ordem fixa (por ponto), para comparar com o cenário sem depender da ordem de edição. */
const sortedCuts = (cuts: readonly PointCut[]) =>
  [...cuts].sort((a, b) => decisionKey(a).localeCompare(decisionKey(b)));

const draftOf = (c: CriticalPointDecision): CriticalDraft => ({
  point: { arameId: c.arameId, pavimentoId: c.pavimentoId, base: c.base },
  cut: decimalToField(c.cortesMm),
  eMin: decimalToField(c.espessuraMinimaMm),
});

const pickPoint = (p: Pick<MeasuredPoint, 'arameId' | 'pavimentoId' | 'base'>) => ({
  arameId: p.arameId,
  pavimentoId: p.pavimentoId,
  base: p.base,
});

/** Valores do rascunho com reserva (0 e o mínimo da camada) enquanto o texto não é número válido. */
function criticalFrom(draft: CriticalDraft, minLayerMm: number): CriticalPointDecision {
  const cut = parseDecimal(draft.cut);
  const eMin = parseDecimal(draft.eMin);
  return {
    ...draft.point,
    cortesMm: cut !== null && cut >= 0 ? cut : 0,
    espessuraMinimaMm: eMin !== null && eMin > 0 ? eMin : minLayerMm,
  };
}

/** Δ resultante e conferência do corte, ou nulos sem ponto crítico válido. */
function evaluateCritical(
  point: DecisionPoint | null,
  draft: CriticalDraft | null,
  profile: Profile,
) {
  if (!point || !draft) return { result: null, check: null };
  const cut = parseDecimal(draft.cut);
  const eMin = parseDecimal(draft.eMin);
  const base = { tPointMm: point.point.tMm, maxTotalMm: profile.camadas.totalMaximaMm };
  const result =
    cut === null || eMin === null
      ? ({ ok: false, erro: 'Digite números, por exemplo 2,5.' } as const)
      : criticalDelta({ ...base, cutMm: cut, eMinMm: eMin });
  const c = criticalFrom(draft, profile.camadas.minimaMm);
  const check = checkCritical(
    { ...base, cutMm: c.cortesMm, eMinMm: c.espessuraMinimaMm },
    profile.camadas.minimaMm,
  );
  return { result, check };
}

/**
 * Ponto de partida sem cenário (ADR 0023): acabamento ancorado no ponto medido mais saliente, sem corte e
 * com a espessura mínima do perfil. Sem medidas, ou se o Δ passar do intervalo, volta a Δ = 0.
 */
function anchoredStart(
  facade: Facade,
  profile: Profile,
): { delta: number; draft: CriticalDraft | null } {
  const p = findProminentPoint(facade, profile);
  if (!p) return { delta: 0, draft: null };
  const eMin = profile.camadas.minimaMm;
  const r = criticalDelta({
    tPointMm: p.tMm,
    cutMm: 0,
    eMinMm: eMin,
    maxTotalMm: profile.camadas.totalMaximaMm,
  });
  if (!r.ok) return { delta: 0, draft: null };
  return {
    delta: r.deltaMm,
    draft: {
      point: { arameId: p.arameId, pavimentoId: p.pavimentoId, base: p.base },
      cut: '0',
      eMin: decimalToField(eMin),
    },
  };
}

/**
 * Estado de trabalho da aba Decisão: Δ, ponto crítico em edição, cenário ativo e opções de exibição.
 * Nada daqui é gravado até "Salvar" (ADR 0022).
 */
export function useDecision(project: Project, facade: Facade, selected: MapPoint | null) {
  const profile = project.perfil;
  const [start] = useState(() => anchoredStart(facade, profile));
  const [delta, setDelta] = useState(start.delta);
  const [draft, setDraft] = useState<CriticalDraft | null>(start.draft);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [valueMode, setValueMode] = useState<ValueMode>('total');
  const [magnet, setMagnet] = useState(true);
  const [extremesBase, setExtremesBase] = useState<Base | null>(null);
  const [reload, setReload] = useState(0);
  const [cuts, setCuts] = useState<PointCut[]>([]);
  const scenario: Scenario | null = project.cenarios.find((c) => c.id === scenarioId) ?? null;
  const entry: ScenarioFacade | undefined = scenario?.fachadas.find(
    (e) => e.fachadaId === facade.id,
  );

  const critical = draft ? criticalFrom(draft, profile.camadas.minimaMm) : null;
  const criticalKey = draft ? decisionKey(draft.point) : null;
  // A fachada depois dos cortes por ponto (ADR 0028); o corte do ponto crítico já entra no Δ.
  const cutFacade = useMemo(
    () => applyPointCuts(facade, cuts, criticalKey),
    [facade, cuts, criticalKey],
  );
  const points: DecisionPoint[] = useMemo(
    () => decisionPoints(cutFacade, profile, { deltaMm: delta, critical, extremesBase }),
    // `critical` é derivado de `draft`; depender dele evita recriar a lista a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cutFacade, profile, delta, draft, extremesBase],
  );
  const criticalPoint = points.find((p) => p.critical) ?? null;
  const { result, check } = evaluateCritical(criticalPoint, draft, profile);

  const chooseCritical = (p: MeasuredPoint | null) =>
    p &&
    setDraft({
      point: { arameId: p.arameId, pavimentoId: p.pavimentoId, base: p.base },
      cut: '0',
      eMin: decimalToField(profile.camadas.minimaMm),
    });
  /** Aceita (mm > 0) ou remove (mm ≤ 0 ou vazio) o corte de um ponto; o mapa recalcula na hora. */
  const setCut = (
    p: Pick<MeasuredPoint, 'arameId' | 'pavimentoId' | 'base'>,
    mm: number | null,
  ) => {
    const key = decisionKey(p);
    const rest = cuts.filter((c) => decisionKey(c) !== key);
    const next = mm !== null && mm > 0 ? [...rest, { ...pickPoint(p), cortesMm: mm }] : rest;
    setCuts(sortedCuts(next));
  };
  const loadScenario = (id: string | null) => {
    const sc = project.cenarios.find((c) => c.id === id);
    const e = sc?.fachadas.find((x) => x.fachadaId === facade.id);
    setScenarioId(sc ? sc.id : null);
    const a = sc ? null : anchoredStart(facade, profile);
    setDelta(sc ? (e?.deltaMm ?? 0) : a!.delta);
    setDraft(e?.pontoCritico ? draftOf(e.pontoCritico) : (a?.draft ?? null));
    setCuts(sortedCuts(e?.cortesPontos ?? []));
    setReload((n) => n + 1);
  };
  // A Medição (sem cenário) nunca é gravada: o que difere do ponto de partida pede um novo cenário.
  const baseDelta = entry ? entry.deltaMm : start.delta;
  const baseCritical = entry
    ? (entry.pontoCritico ?? null)
    : start.draft
      ? criticalFrom(start.draft, profile.camadas.minimaMm)
      : null;
  const dirty =
    delta !== baseDelta ||
    JSON.stringify(critical) !== JSON.stringify(baseCritical) ||
    JSON.stringify(cuts) !== JSON.stringify(sortedCuts(entry?.cortesPontos ?? []));

  return {
    delta,
    setDelta,
    draft,
    setDraft,
    critical,
    criticalPoint,
    result,
    check,
    points,
    cuts,
    cutFacade,
    setCut,
    scenario,
    entry,
    dirty,
    reload,
    bumpReload: () => setReload((n) => n + 1),
    loadScenario,
    valueMode,
    setValueMode,
    magnet,
    setMagnet,
    extremesBase,
    setExtremesBase,
    useSelected: () =>
      selected &&
      chooseCritical(nearestMeasuredPoint(cutFacade, profile, selected.xMm, selected.yMm)),
    useProminent: () => chooseCritical(findProminentPoint(cutFacade, profile)),
  };
}
export type Decision = ReturnType<typeof useDecision>;
