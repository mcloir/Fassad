import { describe, expect, it } from 'vitest';
import { fitMapSize, MAP_GUTTER, MAX_STRETCH, stepZoom, ZOOM_MAX, ZOOM_MIN } from './map-fit';
import { roundedDiff, trendOf } from './trend';

const area = (w: number, h: number) => ({
  w: w + MAP_GUTTER.left + MAP_GUTTER.right,
  h: h + MAP_GUTTER.top + MAP_GUTTER.bottom,
});

describe('fitMapSize', () => {
  it('fachada alta: limita pela altura e estica até MAX_STRETCH', () => {
    // fachada 1:3 (12 × 36); área 900 × 600 → altura 600, proporção real 200 px, esticada a 500 px
    const s = fitMapSize(area(900, 600), { widthMm: 12000, heightMm: 36000 });
    expect(s).toEqual({ w: Math.round(200 * MAX_STRETCH), h: 600 });
  });
  it('fachada larga: limita pela largura, sem esticar', () => {
    const s = fitMapSize(area(600, 900), { widthMm: 30000, heightMm: 10000 });
    expect(s).toEqual({ w: 600, h: 200 });
  });
  it('o zoom multiplica largura e altura e respeita os limites', () => {
    const a = area(500, 400);
    const f = { widthMm: 10000, heightMm: 10000 };
    const base = fitMapSize(a, f);
    expect(fitMapSize(a, f, 2)).toEqual({ w: base.w * 2, h: base.h * 2 });
    expect(fitMapSize(a, f, 999)).toEqual(fitMapSize(a, f, ZOOM_MAX));
    expect(fitMapSize(a, f, 0.001)).toEqual(fitMapSize(a, f, ZOOM_MIN));
  });
  it('sem área ou fachada de tamanho zero devolve 0 × 0', () => {
    expect(fitMapSize({ w: 0, h: 0 }, { widthMm: 1, heightMm: 1 })).toEqual({ w: 0, h: 0 });
    expect(fitMapSize({ w: 10, h: 10 }, { widthMm: 1, heightMm: 1 })).toEqual({ w: 0, h: 0 });
    expect(fitMapSize(area(500, 400), { widthMm: 0, heightMm: 1 })).toEqual({ w: 0, h: 0 });
  });
});

describe('stepZoom', () => {
  it('amplia, reduz e para nos limites', () => {
    expect(stepZoom(1, 1)).toBeCloseTo(1.25);
    expect(stepZoom(1, -1)).toBeCloseTo(0.8);
    expect(stepZoom(ZOOM_MAX, 1)).toBe(ZOOM_MAX);
    expect(stepZoom(ZOOM_MIN, -1)).toBe(ZOOM_MIN);
  });
});

describe('trendOf', () => {
  it('reduzir é bom quando menor é melhor, e aumentar é ruim', () => {
    expect(trendOf('lower', 3, 33, 1)).toBe('bad');
    expect(trendOf('lower', 33, 3, 1)).toBe('good');
  });
  it('aumentar é bom quando maior é melhor', () => {
    expect(trendOf('higher', 0.99, 195.53, 2)).toBe('good');
    expect(trendOf('higher', 195.53, 0.99, 2)).toBe('bad');
  });
  it('diferença abaixo da precisão é igual', () => {
    expect(trendOf('lower', 1, 1.04, 1)).toBe('same');
    expect(trendOf('lower', 1, 1.05, 1)).toBe('bad');
    expect(trendOf('higher', 5, 5, 2)).toBe('same');
    expect(trendOf('lower', 1, NaN, 1)).toBe('same');
  });
});

describe('roundedDiff', () => {
  it('arredonda e nunca devolve −0', () => {
    expect(roundedDiff(1, 1.04, 1)).toBe(0);
    expect(Object.is(roundedDiff(1, 1.04, 1), 0)).toBe(true);
    expect(roundedDiff(0.99, 195.53, 2)).toBe(194.54);
  });
});
