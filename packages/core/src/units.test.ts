import { describe, expect, it } from 'vitest';
import { m2Rounded, MM2_TO_M2, MM3_TO_M3, round3, roundTo } from './units';

describe('unidades e arredondamento', () => {
  it('mm² para m² ao centésimo, nos limites', () => {
    expect(m2Rounded(1_000_000)).toBe(1);
    expect(m2Rounded(4_999)).toBe(0);
    expect(m2Rounded(5_000)).toBe(0.01);
    expect(m2Rounded(0)).toBe(0);
    expect(MM2_TO_M2 * 1e6).toBe(1);
    expect(MM3_TO_M3 * 1e9).toBeCloseTo(1, 12);
  });

  it('roundTo e round3', () => {
    expect(roundTo(1.005, 0)).toBe(1);
    expect(roundTo(12.345, 2)).toBeCloseTo(12.35, 10);
    expect(round3(1.23449)).toBe(1.234);
  });
});
