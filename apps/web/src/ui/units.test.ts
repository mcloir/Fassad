import { describe, expect, it } from 'vitest';
import { formatCount, formatLevel, formatM, mToField, parseMToMm, plural } from './units';

describe('unidades na borda', () => {
  it('mostra metros com vírgula e unidade', () => {
    expect(formatM(3600)).toBe('3,6 m');
    expect(formatM(24000)).toBe('24 m');
    expect(formatM(1234.5)).toBe('1,235 m');
  });

  it('cota e altura em lista sempre com duas casas', () => {
    expect(formatLevel(0)).toBe('0,00 m');
    expect(formatLevel(21000)).toBe('21,00 m');
    expect(formatLevel(32600)).toBe('32,60 m');
    expect(formatLevel(2875)).toBe('2,88 m');
  });

  it('campo de metros sem separador de milhar', () => {
    expect(mToField(24000)).toBe('24');
    expect(mToField(1_234_000)).toBe('1234');
    expect(mToField(2900)).toBe('2,9');
  });

  it('lê metros digitados e converte para mm inteiros', () => {
    expect(parseMToMm('3,6')).toBe(3600);
    expect(parseMToMm('2.9')).toBe(2900);
    expect(parseMToMm('0,0005')).toBe(1);
    expect(parseMToMm('')).toBeNull();
    expect(parseMToMm('abc')).toBeNull();
  });

  it('contagens e plural', () => {
    expect(formatCount(1150)).toBe('1.150');
    expect(plural(1, 'fachada', 'fachadas')).toBe('1 fachada');
    expect(plural(4, 'fachada', 'fachadas')).toBe('4 fachadas');
  });
});
