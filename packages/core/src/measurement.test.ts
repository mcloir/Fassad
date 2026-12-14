import { describe, expect, it } from 'vitest';
import { criticalDelta, findProminentPoint } from './critical-point';
import { evaluateFacade } from './scenario';
import { evaluateScenarioOrMeasurement, measurementFacade } from './measurement';
import { syntheticProject } from './samples/synthetic';

const project = syntheticProject({ id: 'proj', now: new Date('2026-01-01T00:00:00Z') });
const profile = project.perfil;
const facade = project.fachadas[0]!;

describe('Medição ancorada', () => {
  it('o ponto mais saliente fica com a espessura mínima do perfil', () => {
    const p = findProminentPoint(facade, profile)!;
    const r = criticalDelta({
      tPointMm: p.tMm,
      cutMm: 0,
      eMinMm: profile.camadas.minimaMm,
      maxTotalMm: profile.camadas.totalMaximaMm,
    });
    expect(r.ok).toBe(true);
    const anchored = findProminentPoint(measurementFacade(facade, profile), profile)!;
    expect(anchored.tMm).toBeCloseTo(profile.camadas.minimaMm, 1);
  });
  it('não altera a fachada original', () => {
    const before = JSON.stringify(facade);
    measurementFacade(facade, profile);
    expect(JSON.stringify(facade)).toBe(before);
  });
  it('sem cenário usa a Medição ancorada; com cenário, o cenário', () => {
    const raw = evaluateFacade(facade, null, profile);
    const m = evaluateScenarioOrMeasurement(facade, null, profile);
    expect(m.q.cutM2).toBeLessThanOrEqual(raw.q.cutM2);
    const sc = project.cenarios[0];
    if (sc) {
      expect(evaluateScenarioOrMeasurement(facade, sc, profile).q).toEqual(
        evaluateFacade(facade, sc, profile).q,
      );
    }
  });
});
