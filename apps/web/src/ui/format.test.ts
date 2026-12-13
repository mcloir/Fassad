import { describe, expect, it } from 'vitest';
import { decimalToField, formatMm, formatMmOne, parseDecimal } from './format';

describe('formatMm', () => {
  it('usa vírgula decimal e a unidade', () => {
    expect(formatMm(12.5)).toBe('12,5 mm');
    expect(formatMm(50)).toBe('50 mm');
    expect(formatMm(-5)).toBe('-5 mm');
  });
});

describe('parseDecimal', () => {
  it('aceita vírgula e ponto', () => {
    expect(parseDecimal('12,5')).toBe(12.5);
    expect(parseDecimal('12.5')).toBe(12.5);
    expect(parseDecimal(' -3 ')).toBe(-3);
  });

  it.each(['', '  ', 'abc', '1,2,3', '12,', ',5', '1e3', 'Infinity'])('rejeita %j', (text) => {
    expect(parseDecimal(text)).toBeNull();
  });
});

describe('formatMmOne', () => {
  it('fixa uma casa decimal', () => {
    expect(formatMmOne(12)).toBe('12,0 mm');
    expect(formatMmOne(12.54)).toBe('12,5 mm');
  });
});

describe('decimalToField', () => {
  it('troca o ponto pela vírgula, sem unidade', () => {
    expect(decimalToField(12.5)).toBe('12,5');
    expect(decimalToField(7)).toBe('7');
    expect(decimalToField(-0.25)).toBe('-0,25');
  });
});
