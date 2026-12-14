import { useMemo, useState } from 'react';
import {
  applyPointCuts,
  decisionKey,
  decisionPoints,
  findProminentPoint,
  type Base,
  type CriticalDelta,
  type CriticalPointDecision,
  type DecisionPoint,
  type Facade,
  type PointCut,
  type Profile,
  type Project,
  type Scenario,
  type ScenarioFacade,
} from '@fassad/core';
import { decimalToField, parseDecimal } from '../ui/format';
import type { ValueMode } from './MapMarkers';
import { deltaFor as deltaOf, settleCritical, type PointRef } from './criticalFollow';
import {
  ADJUST_PREFIX,
  EMIN_PREFIX,
  adjustText,
  cutText,
  eMinText,
  useChangeLog,
} from './changeLog';

/** Δ do ponto para o texto da espessura mínima (campo de edição). */
const deltaFor = (
  facade: Facade,
  profile: Profile,
  point: PointRef,
  eMinText: string,
  cutMm: number,
): CriticalDelta => deltaOf(facade, profile, point, parseDecimal(eMinText), cutMm);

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

/** Cortes com o do ponto `p` trocado por `mm` (sem corte se vazio ou 0). */
const withCut = (cuts: readonly PointCut[], p: PointRef, mm: number | null): PointCut[] => {
  const key = decisionKey(p);
  const rest = cuts.filter((c) => decisionKey(c) !== key);
  return sortedCuts(mm !== null && mm > 0 ? [...rest, { ...pickPoint(p), cortesMm: mm }] : rest);
};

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

/** Ponto crítico de partida: o do cenário ativo ou, na Medição, o ancorado no mais saliente. */
const baseCriticalOf = (
  entry: ScenarioFacade | undefined,
  start: CriticalDraft | null,
  minLayerMm: number,
) => (entry ? (entry.pontoCritico ?? null) : start ? criticalFrom(start, minLayerMm, 0) : null);

/** Pontos de decisão da fachada cortada; só recalcula quando o crítico muda de fato (compara o conteúdo). */
function useDecisionPoints(
  cutFacade: Facade,
  profile: Profile,
  deltaMm: number,
  critical: CriticalPointDecision | null,
  extremesBase: Base | null,
): DecisionPoint[] {
  const criticalJson = JSON.stringify(critical);
  return useMemo(
    () => decisionPoints(cutFacade, profile, { deltaMm, critical, extremesBase }),
    // `critical` entra pelo conteúdo (`criticalJson`): objeto novo a cada render não refaz a lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cutFacade, profile, deltaMm, criticalJson, extremesBase],
  );
}

/** Estado de trabalho ao carregar um cenário (ou a Medição, se `sc` for indefinido). */
function loadedState(sc: Scenario | undefined, facade: Facade, profile: Profile) {
  const e = sc?.fachadas.find((x) => x.fachadaId === facade.id);
  const a = sc ? null : anchoredStart(facade, profile);
  return {
    delta: sc ? (e?.deltaMm ?? 0) : a!.delta,
    draft: e?.pontoCritico ? draftOf(e.pontoCritico) : (a?.draft ?? null),
    cuts: cutsOf(e),
    log: e?.registro ?? [],
  };
}

/** O trabalho atual difere do ponto de partida (cenário ativo ou Medição)? */
function isDirty(
  now: { delta: number; critical: CriticalPointDecision | null; otherCuts: PointCut[] },
  from: { delta: number; critical: CriticalPointDecision | null; cuts: PointCut[] | undefined },
): boolean {
  return (
    now.delta !== from.delta ||
    JSON.stringify(now.critical) !== JSON.stringify(from.critical) ||
    JSON.stringify(now.otherCuts) !== JSON.stringify(sortedCuts(from.cuts ?? []))
  );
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
 * Estado de trabalho da aba Decisão: Δ, ponto crítico em edição, cortes, cenário ativo e opções de exibição. A fachada cortada (ADR 0028) vale para tudo; a Medição nunca é gravada.
 * Nada daqui é gravado até "Salvar" (ADR 0022). Cada corte, no ponto crítico ou não, recalcula a fachada.
 */
export function useDecision(project: Project, facade: Facade) {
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
  const { log, note, replaceLog } = useChangeLog();
  const scenario: Scenario | null = project.cenarios.find((c) => c.id === scenarioId) ?? null;
  const entry: ScenarioFacade | undefined = scenario?.fachadas.find(
    (e) => e.fachadaId === facade.id,
  );

  const criticalKey = draft ? decisionKey(draft.point) : null;
  const criticalCut = cutAt(cuts, criticalKey);
  const critical = draft ? criticalFrom(draft, minLayerMm, criticalCut) : null;
  const cutFacade = useMemo(() => applyPointCuts(facade, cuts), [facade, cuts]);
  const points = useDecisionPoints(cutFacade, profile, delta, critical, extremesBase);
  const criticalPoint = points.find((p) => p.critical) ?? null;
  const result =
    draft && criticalPoint ? deltaFor(facade, profile, draft.point, draft.eMin, criticalCut) : null;

  /** Aplica o Δ do ponto crítico quando o resultado é válido; senão a tela mostra o erro e o Δ fica. */
  const applyDelta = (r: CriticalDelta) => r.ok && setDelta(r.deltaMm);
  /** Aceita (mm > 0) ou remove (vazio ou 0) o corte de qualquer ponto; a fachada recalcula na hora. */
  const setCut = (p: PointRef, mm: number | null) => {
    const next = withCut(cuts, p, mm);
    setCuts(next);
    if (!draft) return;
    const s = settleCritical(facade, profile, draft.point, parseDecimal(draft.eMin), next);
    if (decisionKey(s.point) !== criticalKey)
      setDraft({ point: pickPoint(s.point), eMin: draft.eMin });
    applyDelta(s.delta);
    const deltaTo = s.delta.ok ? s.delta.deltaMm : null;
    note(cutText(facade, p, mm, { from: draft.point, to: s.point, deltaFrom: delta, deltaTo }));
  };
  /** Espessura mínima do ponto crítico, em campo próprio: recalcula o Δ a cada valor válido. */
  const setEMin = (text: string) => {
    if (!draft) return;
    setDraft({ ...draft, eMin: text });
    const r = deltaFor(facade, profile, draft.point, text, criticalCut);
    applyDelta(r);
    if (r.ok) note(eMinText(text, r.deltaMm), EMIN_PREFIX);
  };
  /** Ajuste livre de espessura da fachada inteira (cartão «Ajuste de espessura»). */
  const adjust = (mm: number) => {
    setDelta(mm);
    note(adjustText(mm), ADJUST_PREFIX);
  };
  const loadScenario = (id: string | null) => {
    const sc = project.cenarios.find((c) => c.id === id);
    const st = loadedState(sc, facade, profile);
    setScenarioId(sc ? sc.id : null);
    setDelta(st.delta);
    setDraft(st.draft);
    setCuts(st.cuts);
    replaceLog(st.log);
    setReload((n) => n + 1);
  };
  const otherCuts = sortedCuts(cuts.filter((c) => decisionKey(c) !== criticalKey));
  const dirty = isDirty(
    { delta, critical, otherCuts },
    {
      delta: entry ? entry.deltaMm : start.delta,
      critical: baseCriticalOf(entry, start.draft, minLayerMm),
      cuts: entry?.cortesPontos,
    },
  );

  return {
    delta,
    adjust,
    log,
    draft,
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
    /** Crítico e Δ que um corte no ponto `p` daria, para pré-visualizar antes de aceitar. */
    previewCut: (p: PointRef, cutMm: number) =>
      draft &&
      settleCritical(
        facade,
        profile,
        draft.point,
        parseDecimal(draft.eMin),
        withCut(cuts, p, cutMm),
      ),
    scenario,
    entry,
    dirty,
    reload,
    bumpReload: () => setReload((n) => n + 1),
    loadScenario,
    ...display,
  };
}
export type Decision = ReturnType<typeof useDecision>;
