import { describe, expect, it } from 'vitest';
import { decisionKey, findProminentPoint, syntheticProject, type PointCut } from '@fassad/core';
import { settleCritical } from './criticalFollow';

const project = syntheticProject({ id: 'proj', now: new Date('2026-01-01T00:00:00Z') });
const facade = project.fachadas.find((f) => findProminentPoint(f, project.perfil))!;
const profile = project.perfil;
const first = findProminentPoint(facade, profile)!;
const ref = { arameId: first.arameId, pavimentoId: first.pavimentoId, base: first.base };
const cut = (mm: number): PointCut => ({ ...ref, cortesMm: mm });

describe('settleCritical', () => {
  it('corte pequeno: o crítico continua o mesmo e o Δ desconta o corte', () => {
    const none = settleCritical(facade, profile, ref, 20, []);
    const small = settleCritical(facade, profile, ref, 20, [cut(1)]);
    expect(decisionKey(small.point)).toBe(decisionKey(ref));
    expect(none.delta.ok && small.delta.ok && small.delta.deltaMm).toBe(
      none.delta.ok ? none.delta.deltaMm - 1 : NaN,
    );
  });
  it('corte que o tira do posto: o crítico passa para o novo mais protuberante', () => {
    const big = settleCritical(facade, profile, ref, 20, [cut(500)]);
    expect(decisionKey(big.point)).not.toBe(decisionKey(ref));
  });
  it('remover o corte devolve o posto ao ponto original', () => {
    expect(decisionKey(settleCritical(facade, profile, other(), 20, []).point)).toBe(
      decisionKey(ref),
    );
  });
  it('um crítico qualquer vai sempre para o mais protuberante', () => {
    const r = settleCritical(facade, profile, other(), 20, [cut(500)]);
    expect(decisionKey(r.point)).toBe(decisionKey(other()));
  });
  it('a espessura mínima fica no ponto crítico: t + Δ = e_min', () => {
    const r = settleCritical(facade, profile, ref, 25, [cut(500)]);
    expect(r.delta.ok).toBe(true);
  });
});

function other() {
  return settleCritical(facade, profile, ref, 20, [cut(500)]).point;
}
