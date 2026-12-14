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

/** Rótulo do ponto para textos: arame, pavimento e, se houver mais de um, o ponto de medição. */
export function refLabel(facade: Facade, p: PointRef): string {
  const wire = facade.arames.find((w) => w.id === p.arameId)?.rotulo ?? '';
  const floor = facade.pavimentos.find((f) => f.id === p.pavimentoId)?.nome ?? '';
  const pm =
    facade.pontosMedicao.length > 1
      ? facade.pontosMedicao.find((m) => m.id === p.base)?.nome
      : null;
  return [wire, floor, pm].filter(Boolean).join(' · ');
}

/**
 * Ponto crítico depois de uma mudança nos cortes: a espessura mínima vai SEMPRE para o ponto mais
 * protuberante da fachada já cortada. Cortar o crítico só reduz o Δ enquanto ele continuar o mais
 * protuberante; se o corte o tirar desse posto, o posto passa ao novo mais protuberante. O Δ leva esse ponto a
 * `eMin`, descontando o corte dele.
 */
export function settleCritical(
  facade: Facade,
  profile: Profile,
  critical: PointRef,
  eMin: number | null,
  cuts: readonly PointCut[],
): { point: PointRef; delta: CriticalDelta } {
  const point = findProminentPoint(applyPointCuts(facade, cuts), profile) ?? critical;
  return { point, delta: deltaFor(facade, profile, point, eMin, cutAt(cuts, decisionKey(point))) };
}
