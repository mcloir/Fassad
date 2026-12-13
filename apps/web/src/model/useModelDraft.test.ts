import { describe, expect, it } from 'vitest';
import { parseFloors } from './useModelDraft';

describe('parseFloors', () => {
  it('vazio é nenhuma cota; ponto e vírgula separa; vírgula decimal vale', () => {
    expect(parseFloors('')).toEqual([]);
    expect(parseFloors('  ')).toEqual([]);
    expect(parseFloors('3000; 6000;9000')).toEqual([3000, 6000, 9000]);
    expect(parseFloors('2999,5')).toEqual([2999.5]);
  });
  it('qualquer item que não seja número invalida a lista', () => {
    for (const t of ['abc', '3000;', ';3000', '3000; x', '1e3', 'NaN', '0x10']) {
      expect(parseFloors(t)).toBeNull();
    }
  });
});
