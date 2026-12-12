import { describe, expect, it } from 'vitest';
import { classifyThickness, cutDepthMm, thicknessMm, type ThicknessParams } from './thickness';

// Valores de EXEMPLO (os do README); não são normativos nem de projeto algum.
const EXAMPLE: ThicknessParams = { minLayerMm: 20, maxLayerMm: 50, maxTotalMm: 80 };

describe('thicknessMm', () => {
  it('é a medida menos o valor de partida', () => {
    expect(thicknessMm(165, 150)).toBe(15);
    expect(thicknessMm(180, 150)).toBe(30);
  });

  it('aceita espessura negativa (a base passa do plano de acabamento)', () => {
    expect(thicknessMm(140, 150)).toBe(-10);
  });

  it('rejeita valores que não são números finitos', () => {
    expect(() => thicknessMm(Number.NaN, 150)).toThrow(RangeError);
    expect(() => thicknessMm(100, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('classifyThickness', () => {
  it.each([
    [-5, 'cut'],
    [19.9, 'cut'],
    [20, 'single-layer'],
    [50, 'single-layer'],
    [50.1, 'layers-with-mesh'],
    [80, 'layers-with-mesh'],
    [80.1, 'out-of-range'],
  ] as const)('espessura %s mm → %s (limites exatos do exemplo)', (t, expected) => {
    expect(classifyThickness(t, EXAMPLE)).toBe(expected);
  });

  it('usa os parâmetros recebidos, não valores fixos', () => {
    const rigid: ThicknessParams = { minLayerMm: 10, maxLayerMm: 20, maxTotalMm: 30 };
    expect(classifyThickness(25, rigid)).toBe('layers-with-mesh');
    expect(classifyThickness(25, EXAMPLE)).toBe('single-layer');
  });

  it('rejeita espessura que não é número finito', () => {
    expect(() => classifyThickness(Number.NaN, EXAMPLE)).toThrow(RangeError);
  });

  it.each([
    { minLayerMm: 0, maxLayerMm: 50, maxTotalMm: 80 },
    { minLayerMm: 60, maxLayerMm: 50, maxTotalMm: 80 },
    { minLayerMm: 20, maxLayerMm: 90, maxTotalMm: 80 },
    { minLayerMm: Number.NaN, maxLayerMm: 50, maxTotalMm: 80 },
  ])('rejeita parâmetros inconsistentes %#', (params) => {
    expect(() => classifyThickness(30, params)).toThrow(RangeError);
  });
});

describe('profundidade de corte', () => {
  it('mínimo − t abaixo do mínimo; zero no mínimo exato e acima', () => {
    expect(cutDepthMm(10, 20)).toBe(10);
    expect(cutDepthMm(-10, 20)).toBe(30);
    expect(cutDepthMm(20, 20)).toBe(0);
    expect(cutDepthMm(35, 20)).toBe(0);
  });

  it('recusa valores não finitos', () => {
    expect(() => cutDepthMm(Number.NaN, 20)).toThrow(RangeError);
    expect(() => cutDepthMm(10, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
