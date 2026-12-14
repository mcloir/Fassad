import {
  applyPointCuts,
  criticalDelta,
  decisionKey,
  findProminentPoint,
  measuredPoints,
  type CriticalDelta,
  type Facade,
  type MeasuredPoint,
  type PointCut,
  type Profile,
} from '@fassad/core';

export type PointRef = Pick<MeasuredPoint, 'arameId' | 'pavimentoId' | 'base'>;

/** Δ que leva o ponto a `eMin` depois do corte; `t` é o do levantamento, sem corte (ADR 0017 e 0028). */
export function deltaFor(
  facade: Facade,
  profile: Profile,
  point: PointRef,
  eMin: number | null,
  cutMm: number,
): CriticalDelta {
  const key = decisionKey(point);
  const t = measuredPoints(facade, profile).find((p) => decisionKey(p) === key)?.tMm;
  if (t === undefined) return { ok: false, erro: 'Ponto sem medida.' };
  if (eMin === null) return { ok: false, erro: 'Digite números, por exemplo 20.' };
  return criticalDelta({
    tPointMm: t,
    cutMm,
    eMinMm: eMin,
    maxTotalMm: profile.camadas.totalMaximaMm,
  });
}

const cutAt = (cuts: readonly PointCut[], key: string) =>
  cuts.find((c) => decisionKey(c) === key)?.cortesMm ?? 0;

/**
 * Ponto crítico depois de uma mudança nos cortes. O crítico é o ponto mais saliente da fachada já cortada:
 * se o atual era o mais saliente antes do corte, ele passa para o que for o mais saliente depois (cortar o
 * crítico até ele deixar de ser o mais saliente transfere o posto); um crítico escolhido à mão, que não era o
 * mais saliente, fica onde está. O Δ leva o crítico a `eMin` descontando o corte dele.
 */
export function settleCritical(
  facade: Facade,
  profile: Profile,
  critical: PointRef,
  eMin: number | null,
  before: readonly PointCut[],
  after: readonly PointCut[],
): { point: PointRef; delta: CriticalDelta } {
  const prev = findProminentPoint(applyPointCuts(facade, before), profile);
  const follows = prev !== null && decisionKey(prev) === decisionKey(critical);
  const next = follows ? findProminentPoint(applyPointCuts(facade, after), profile) : null;
  const point = next ?? critical;
  return {
    point,
    delta: deltaFor(facade, profile, point, eMin, cutAt(after, decisionKey(point))),
  };
}
