import { useMemo, useState } from 'react';
import {
  applyPointCuts,
  criticalDelta,
  decisionKey,
  decisionPoints,
  measuredPoints,
  nearestMeasuredPoint,
  findProminentPoint,
  type Base,
  type CriticalDelta,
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

type PointRef = Pick<MeasuredPoint, 'arameId' | 'pavimentoId' | 'base'>;

/** Ponto crítico em edição: o ponto medido e o texto da espessura mínima (o corte vive em `cuts`). */
export interface CriticalDraft {
  point: PointRef;
  eMin: string;
}

const pickPoint = (p: PointRef): PointRef => ({
  arameId: p.arameId,
  pavimentoId: p.pavimentoId,
  base: p.base,
});

/** Cortes em ordem fixa (por ponto), para comparar com o cenário sem depender da ordem de edição. */
const sortedCuts = (cuts: readonly PointCut[]) =>
  [...cuts].sort((a, b) => decisionKey(a).localeCompare(decisionKey(b)));

const cutAt = (cuts: readonly PointCut[], key: string | null) =>
  cuts.find((c) => decisionKey(c) === key)?.cortesMm ?? 0;

/** Cortes de um cenário na tela: os por ponto mais o do ponto crítico, que é um corte como os outros. */
const cutsOf = (e: ScenarioFacade | undefined): PointCut[] => {
  const c = e?.pontoCritico;
  const crit = c && c.cortesMm > 0 ? [{ ...pickPoint(c), cortesMm: c.cortesMm }] : [];
  return sortedCuts([...(e?.cortesPontos ?? []), ...crit]);
};

const draftOf = (c: CriticalPointDecision): CriticalDraft => ({
  point: pickPoint(c),
  eMin: decimalToField(c.espessuraMinimaMm),
});

/** Valores do rascunho com reserva (o mínimo da camada) enquanto o texto não é número válido. */
function criticalFrom(
  draft: CriticalDraft,
  minLayerMm: number,
  cutMm: number,
): CriticalPointDecision {
  const eMin = parseDecimal(draft.eMin);
  return {
    ...draft.point,
    cortesMm: cutMm,
    espessuraMinimaMm: eMin !== null && eMin > 0 ? eMin : minLayerMm,
  };
}

/** Δ que leva o ponto a `e_min` depois do corte; `t` é o do levantamento, sem corte (ADR 0017 e 0028). */
function deltaFor(
  facade: Facade,
  profile: Profile,
  point: PointRef,
  eMinText: string,
  cutMm: number,
): CriticalDelta {
  const key = decisionKey(point);
  const t = measuredPoints(facade, profile).find((p) => decisionKey(p) === key)?.tMm;
  const eMin = parseDecimal(eMinText);
  if (t === undefined) return { ok: false, erro: 'Ponto sem medida.' };
  if (eMin === null) return { ok: false, erro: 'Digite números, por exemplo 20.' };
  return criticalDelta({
    tPointMm: t,
    cutMm,
    eMinMm: eMin,
    maxTotalMm: profile.camadas.totalMaximaMm,
  });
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
  const eMin = decimalToField(profile.camadas.minimaMm);
  const r = deltaFor(facade, profile, p, eMin, 0);
  return r.ok
    ? { delta: r.deltaMm, draft: { point: pickPoint(p), eMin } }
    : { delta: 0, draft: null };
}

/** Opções de exibição do mapa: valor mostrado, unidades, rótulos, ímã e filtro dos extremos. */
function useDisplayOptions() {
  const [valueMode, setValueMode] = useState<ValueMode>('total');
  const [showUnits, setShowUnits] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [magnet, setMagnet] = useState(true);
  const [extremesBase, setExtremesBase] = useState<Base | null>(null);
  return {
    valueMode,
    setValueMode,
    showUnits,
    setShowUnits,
    showAll,
    setShowAll,
    magnet,
    setMagnet,
    extremesBase,
    setExtremesBase,
  };
}

/**
 * Estado de trabalho da aba Decisão: Δ, ponto crítico em edição, cortes, cenário ativo e opções de exibição.
 * Nada daqui é gravado até "Salvar" (ADR 0022). Cada corte, no ponto crítico ou não, recalcula a fachada.
 */
export function useDecision(project: Project, facade: Facade, selected: MapPoint | null) {
  const profile = project.perfil;
  const minLayerMm = profile.camadas.minimaMm;
  const [start] = useState(() => anchoredStart(facade, profile));
  const [delta, setDelta] = useState(start.delta);
  const [draft, setDraft] = useState<CriticalDraft | null>(start.draft);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const display = useDisplayOptions();
  const { extremesBase } = display;
  const [reload, setReload] = useState(0);
  const [cuts, setCuts] = useState<PointCut[]>([]);
  const scenario: Scenario | null = project.cenarios.find((c) => c.id === scenarioId) ?? null;
  const entry: ScenarioFacade | undefined = scenario?.fachadas.find(
    (e) => e.fachadaId === facade.id,
  );

  const criticalKey = draft ? decisionKey(draft.point) : null;
  const criticalCut = cutAt(cuts, criticalKey);
  const critical = draft ? criticalFrom(draft, minLayerMm, criticalCut) : null;
  // A fachada depois de todos os cortes (ADR 0028); o Δ do ponto crítico já descontou o corte dele.
  const cutFacade = useMemo(() => applyPointCuts(facade, cuts), [facade, cuts]);
  const points: DecisionPoint[] = useMemo(
    () => decisionPoints(cutFacade, profile, { deltaMm: delta, critical, extremesBase }),
    // `critical` é derivado de `draft` e dos cortes; depender deles evita recriar a lista a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cutFacade, profile, delta, draft, extremesBase],
  );
  const criticalPoint = points.find((p) => p.critical) ?? null;
  const result =
    draft && criticalPoint ? deltaFor(facade, profile, draft.point, draft.eMin, criticalCut) : null;

  /** Aplica o Δ do ponto crítico quando o resultado é válido; senão a tela mostra o erro e o Δ fica. */
  const applyDelta = (r: CriticalDelta) => r.ok && setDelta(r.deltaMm);
  const chooseCritical = (p: MeasuredPoint | null) => {
    if (!p) return;
    const eMin = draft?.eMin ?? decimalToField(minLayerMm);
    setDraft({ point: pickPoint(p), eMin });
    applyDelta(deltaFor(facade, profile, p, eMin, cutAt(cuts, decisionKey(p))));
  };
  /** Aceita (mm > 0) ou remove (vazio ou 0) o corte de qualquer ponto; a fachada recalcula na hora. */
  const setCut = (p: PointRef, mm: number | null) => {
    const key = decisionKey(p);
    const rest = cuts.filter((c) => decisionKey(c) !== key);
    const next = mm !== null && mm > 0 ? [...rest, { ...pickPoint(p), cortesMm: mm }] : rest;
    setCuts(sortedCuts(next));
    if (draft && key === criticalKey) {
      applyDelta(
        deltaFor(facade, profile, draft.point, draft.eMin, mm !== null && mm > 0 ? mm : 0),
      );
    }
  };
  /** Espessura mínima do ponto crítico, em campo próprio: recalcula o Δ a cada valor válido. */
  const setEMin = (text: string) => {
    if (!draft) return;
    setDraft({ ...draft, eMin: text });
    applyDelta(deltaFor(facade, profile, draft.point, text, criticalCut));
  };
  const loadScenario = (id: string | null) => {
    const sc = project.cenarios.find((c) => c.id === id);
    const e = sc?.fachadas.find((x) => x.fachadaId === facade.id);
    setScenarioId(sc ? sc.id : null);
    const a = sc ? null : anchoredStart(facade, profile);
    setDelta(sc ? (e?.deltaMm ?? 0) : a!.delta);
    setDraft(e?.pontoCritico ? draftOf(e.pontoCritico) : (a?.draft ?? null));
    setCuts(cutsOf(e));
    setReload((n) => n + 1);
  };
  // A Medição (sem cenário) nunca é gravada: o que difere do ponto de partida pede um novo cenário.
  const otherCuts = sortedCuts(cuts.filter((c) => decisionKey(c) !== criticalKey));
  const baseCritical = entry
    ? (entry.pontoCritico ?? null)
    : start.draft
      ? criticalFrom(start.draft, minLayerMm, 0)
      : null;
  const dirty =
    delta !== (entry ? entry.deltaMm : start.delta) ||
    JSON.stringify(critical) !== JSON.stringify(baseCritical) ||
    JSON.stringify(otherCuts) !== JSON.stringify(sortedCuts(entry?.cortesPontos ?? []));

  return {
    delta,
    setDelta,
    draft,
    setDraft,
    critical,
    criticalPoint,
    result,
    belowProfileMin: critical !== null && critical.espessuraMinimaMm < minLayerMm,
    points,
    cuts,
    otherCuts,
    cutOf: (key: string) => cutAt(cuts, key),
    cutFacade,
    setCut,
    setEMin,
    /** Δ que um corte no ponto crítico daria, para pré-visualizar antes de aceitar. */
    previewDelta: (cutMm: number) =>
      draft ? deltaFor(facade, profile, draft.point, draft.eMin, cutMm) : null,
    scenario,
    entry,
    dirty,
    reload,
    bumpReload: () => setReload((n) => n + 1),
    loadScenario,
    ...display,
    useSelected: () =>
      selected && chooseCritical(nearestMeasuredPoint(facade, profile, selected.xMm, selected.yMm)),
    useProminent: () => chooseCritical(findProminentPoint(facade, profile)),
  };
}
export type Decision = ReturnType<typeof useDecision>;
