import { describe, expect, it } from 'vitest';
import { criticalDelta } from './critical-point';
import { thicknessMm } from './thickness';
import {
  distanceAfterCutMm,
  finishDistanceMm,
  mortarFromWireMm,
  reliefDeviationMm,
  reliefKind,
} from './wire-plane';

// Exemplo do dono (valores só ilustrativos): arame a 150 mm da referência; saliência 100 mm, ponto mais fundo 170 mm.
const D0 = 150;
const PROTRUDING = 100;
const DEEP = 170;
const E_MIN = 20;

describe('relevo em relação ao arame guia', () => {
  it('m < d₀ é saliência, m > d₀ é reentrância, m = d₀ está alinhado', () => {
    expect(reliefKind(PROTRUDING, D0)).toBe('protrusion');
    expect(reliefKind(DEEP, D0)).toBe('recess');
    expect(reliefKind(150, D0)).toBe('flush');
    expect(reliefDeviationMm(PROTRUDING, D0)).toBe(-50);
    expect(reliefDeviationMm(DEEP, D0)).toBe(20);
  });

  it('recusa valores não finitos', () => {
    expect(() => reliefKind(Number.NaN, D0)).toThrow(RangeError);
    expect(() => reliefDeviationMm(100, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('plano de acabamento ancorado na saliência (exemplo do dono)', () => {
  it('sem corte: 20 mm sobre a saliência dá 90 mm no ponto mais fundo', () => {
    const r = criticalDelta({
      tPointMm: thicknessMm(PROTRUDING, D0),
      cutMm: 0,
      eMinMm: E_MIN,
      maxTotalMm: 200,
    });
    expect(r).toEqual({ ok: true, deltaMm: 70 });
    const delta = r.ok ? r.deltaMm : NaN;
    const finish = finishDistanceMm(D0, delta);
    expect(finish).toBe(80); // acabamento a 80 mm do arame
    expect(mortarFromWireMm(PROTRUDING, finish)).toBe(20); // sobre a saliência
    expect(mortarFromWireMm(DEEP, finish)).toBe(90); // (170 − 150) + (150 − 100) + 20
    expect(thicknessMm(DEEP, D0) + delta).toBe(90); // mesma conta pela espessura
  });

  it('cortando 40 mm da saliência: a medida vai de 100 a 140 e o fundo cai para 50 mm', () => {
    expect(distanceAfterCutMm(PROTRUDING, 40)).toBe(140);
    const r = criticalDelta({
      tPointMm: thicknessMm(PROTRUDING, D0),
      cutMm: 40,
      eMinMm: E_MIN,
      maxTotalMm: 200,
    });
    expect(r).toEqual({ ok: true, deltaMm: 30 });
    const delta = r.ok ? r.deltaMm : NaN;
    const finish = finishDistanceMm(D0, delta);
    expect(finish).toBe(120);
    expect(mortarFromWireMm(distanceAfterCutMm(PROTRUDING, 40), finish)).toBe(20);
    expect(mortarFromWireMm(DEEP, finish)).toBe(50); // (170 − 150) + (150 − 140) + 20
  });

  it('o ajuste do pavimento também afasta o acabamento do arame', () => {
    expect(finishDistanceMm(150, 30, 5)).toBe(115);
  });

  it('corte negativo e valores não finitos são recusados', () => {
    expect(() => distanceAfterCutMm(100, -1)).toThrow(RangeError);
    expect(() => distanceAfterCutMm(Number.NaN, 1)).toThrow(RangeError);
    expect(() => finishDistanceMm(150, Number.NaN)).toThrow(RangeError);
    expect(() => mortarFromWireMm(100, Number.NaN)).toThrow(RangeError);
  });
});
