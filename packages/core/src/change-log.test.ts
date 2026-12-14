import { describe, expect, it } from 'vitest';
import { CHANGE_LOG_MAX, scenarioFacadeSchema } from './model';

const base = { fachadaId: 'f1', deltaMm: 0, deltasPavimento: [], areas: [] };

describe('registro de alterações do cenário', () => {
  it('é opcional: cenários antigos seguem válidos', () => {
    expect(scenarioFacadeSchema.safeParse(base).success).toBe(true);
  });
  it('aceita entradas até o limite e recusa texto longo demais ou excesso', () => {
    const e = { em: '2026-01-01T00:00:00.000Z', texto: 'Corte de 20,0 mm.' };
    expect(scenarioFacadeSchema.safeParse({ ...base, registro: [e] }).success).toBe(true);
    const cheio = Array.from({ length: CHANGE_LOG_MAX }, () => e);
    expect(scenarioFacadeSchema.safeParse({ ...base, registro: cheio }).success).toBe(true);
    expect(scenarioFacadeSchema.safeParse({ ...base, registro: [...cheio, e] }).success).toBe(
      false,
    );
    const longo = { ...e, texto: 'x'.repeat(401) };
    expect(scenarioFacadeSchema.safeParse({ ...base, registro: [longo] }).success).toBe(false);
  });
});
