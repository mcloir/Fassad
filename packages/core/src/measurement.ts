import { criticalDelta, findProminentPoint } from './critical-point';
import type { Facade, Scenario } from './model';
import type { Profile } from './profile';
import { evaluateFacade, type ScenarioEvaluation } from './scenario';
import { sliceFacade } from './slice';

/**
 * A Medição como abre (ADR 0023): sem cortes e com o plano de acabamento ancorado no ponto medido mais
 * saliente, que fica com a espessura mínima do perfil (Δ = e_min − t do ponto). Sem medidas, ou se o Δ passar
 * do intervalo do perfil, é o levantamento cru (Δ = 0).
 */
export function measurementFacade(f: Facade, profile: Profile): Facade {
  const p = findProminentPoint(f, profile);
  if (!p) return f;
  const r = criticalDelta({
    tPointMm: p.tMm,
    cutMm: 0,
    eMinMm: profile.camadas.minimaMm,
    maxTotalMm: profile.camadas.totalMaximaMm,
  });
  return r.ok ? sliceFacade(f, r.deltaMm) : f;
}

/** Avalia a fachada num cenário; sem cenário (`null`) é a Medição ancorada, não o levantamento cru. */
export function evaluateScenarioOrMeasurement(
  f: Facade,
  sc: Scenario | null,
  profile: Profile,
  cellCap?: number,
): ScenarioEvaluation {
  return sc
    ? evaluateFacade(f, sc, profile, cellCap)
    : evaluateFacade(measurementFacade(f, profile), null, profile, cellCap);
}
