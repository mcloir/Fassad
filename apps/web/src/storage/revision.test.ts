import { describe, expect, it } from 'vitest';
import { nextRevision, StaleRevisionError } from './revision';

describe('revisão do registro', () => {
  it('criar: sem registro e sem revisão esperada dá revisão 1', () => {
    expect(nextRevision(null, null)).toBe(1);
  });

  it('atualizar com a revisão atual avança um', () => {
    expect(nextRevision(4, 4)).toBe(5);
  });

  it('gravação com revisão antiga é recusada (outra aba gravou antes)', () => {
    expect(() => nextRevision(5, 4)).toThrow(StaleRevisionError);
  });

  it('criar por cima de um registro existente é recusado', () => {
    expect(() => nextRevision(1, null)).toThrow(StaleRevisionError);
  });

  it('atualizar um registro que foi excluído é recusado', () => {
    expect(() => nextRevision(null, 3)).toThrow(StaleRevisionError);
  });
});
