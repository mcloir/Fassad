/**
 * Regra de concorrência entre abas (ADR 0003): cada registro guarda uma `revisao`; a gravação só
 * passa se quem grava conhece a revisão atual. Lógica pura, testada sem IndexedDB.
 */

export class StaleRevisionError extends Error {
  constructor() {
    super('O projeto foi alterado em outra aba.');
    this.name = 'StaleRevisionError';
  }
}

/**
 * Próxima revisão de um registro. `stored` é a revisão gravada (null se não existe);
 * `expected` é a que quem grava leu (null para criar). Lança `StaleRevisionError` se divergirem.
 */
export function nextRevision(stored: number | null, expected: number | null): number {
  if (stored !== expected) throw new StaleRevisionError();
  return (stored ?? 0) + 1;
}
