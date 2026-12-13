import { describe, expect, it } from 'vitest';
import type { Facade, Scenario } from './model';
import { decisionKey } from './decision';
import { applyPointCuts, checkPointCut } from './point-cuts';
import { putScenarioFacade, newScenario, scenarioFacade } from './scenario';
import { syntheticProject } from './samples/synthetic';

const pt = (arameId: string, medidaMm: number | null) => ({
  arameId,
  pavimentoId: 'p0',
  base: 'b0',
  medidaMm,
  data: null,
  observacao: '',
});
const facade = { pontos: [pt('a', 100), pt('b', 150), pt('c', null)] } as unknown as Facade;
const cut = (arameId: string, cortesMm: number) => ({
  arameId,
  pavimentoId: 'p0',
  base: 'b0',
  cortesMm,
});
const medidas = (f: Facade) => f.pontos.map((p) => p.medidaMm);

describe('applyPointCuts', () => {
  it('leva a medida de m a m + corte (exemplo do dono: 100 mm, corta 30 mm, vai a 130 mm)', () => {
    expect(medidas(applyPointCuts(facade, [cut('a', 30)]))).toEqual([130, 150, null]);
  });
  it('sem corte válido devolve a mesma fachada', () => {
    expect(applyPointCuts(facade, [])).toBe(facade);
    for (const c of [0, -5, NaN, Infinity]) {
      expect(applyPointCuts(facade, [cut('a', c)])).toBe(facade);
    }
  });
  it('não corta ponto sem medida e não inventa ponto que não existe', () => {
    const f = applyPointCuts(facade, [cut('c', 20), cut('z', 20)]);
    expect(medidas(f)).toEqual([100, 150, null]);
  });
  it('corte repetido no mesmo ponto vale o último; o ponto ignorado não corta', () => {
    expect(medidas(applyPointCuts(facade, [cut('a', 10), cut('a', 40)]))).toEqual([140, 150, null]);
    expect(medidas(applyPointCuts(facade, [cut('a', 40)], decisionKey(cut('a', 1))))).toEqual([
      100,
      150,
      null,
    ]);
  });
  it('não altera a fachada original', () => {
    applyPointCuts(facade, [cut('a', 30)]);
    expect(medidas(facade)).toEqual([100, 150, null]);
  });
});

describe('checkPointCut', () => {
  it('aceita de 0 ao limite, inclusive, e recusa fora disso', () => {
    expect(checkPointCut(0, 1000)).toBeNull();
    expect(checkPointCut(1000, 1000)).toBeNull();
    expect(checkPointCut(1000.1, 1000)).not.toBeNull();
    expect(checkPointCut(-0.1, 1000)).not.toBeNull();
    expect(checkPointCut(NaN, 1000)).not.toBeNull();
  });
});

describe('cortes por ponto no cenário', () => {
  it('scenarioFacade aplica os cortes do cenário junto do Δ', () => {
    const project = syntheticProject({ id: 'proj', now: new Date('2026-01-01T00:00:00Z') });
    const f = project.fachadas[0]!;
    const first = f.pontos.find((p) => p.medidaMm !== null)!;
    const base = newScenario(project, { id: 's1', nome: 'C' });
    const entry = {
      ...base.fachadas[0]!,
      deltaMm: 5,
      cortesPontos: [{ ...pick(first), cortesMm: 30 }],
    };
    const sc: Scenario = putScenarioFacade(base, entry);
    const out = scenarioFacade(f, sc).pontos.find((p) => decisionKey(p) === decisionKey(first))!;
    expect(out.medidaMm).toBe(first.medidaMm! + 5 + 30);
  });
  it('o ponto crítico do cenário não conta o corte duas vezes', () => {
    const project = syntheticProject({ id: 'proj', now: new Date('2026-01-01T00:00:00Z') });
    const f = project.fachadas[0]!;
    const first = f.pontos.find((p) => p.medidaMm !== null)!;
    const base = newScenario(project, { id: 's1', nome: 'C' });
    const entry = {
      ...base.fachadas[0]!,
      cortesPontos: [{ ...pick(first), cortesMm: 30 }],
      pontoCritico: { ...pick(first), cortesMm: 30, espessuraMinimaMm: 20 },
    };
    const out = scenarioFacade(f, putScenarioFacade(base, entry)).pontos.find(
      (p) => decisionKey(p) === decisionKey(first),
    )!;
    expect(out.medidaMm).toBe(first.medidaMm);
  });
});

const pick = (p: { arameId: string; pavimentoId: string; base: string }) => ({
  arameId: p.arameId,
  pavimentoId: p.pavimentoId,
  base: p.base,
});
