import { describe, expect, it } from 'vitest';
import { exampleProfile, profileErrors } from '@fassad/core';
import { draftFromProfile, profileFromDraft, PROFILE_GROUPS } from './profile-fields';

describe('rascunho do perfil', () => {
  it('ida e volta do perfil de exemplo sem perda (vírgula decimal no campo)', () => {
    const p = exampleProfile();
    const d = draftFromProfile(p);
    expect(d['tela.fioMm']).toBe('1,24');
    expect(d['tela.perdaPct']).toBe('');
    expect(profileFromDraft(d)).toEqual(p);
  });

  it('todos os campos numéricos do perfil estão na tela', () => {
    const paths = PROFILE_GROUPS.flatMap((g) => g.fields.map((f) => f.path));
    expect(paths).toHaveLength(new Set(paths).size);
    expect(Object.keys(draftFromProfile(exampleProfile())).length).toBe(paths.length + 3);
  });

  it('campo obrigatório vazio ou com texto vira erro no próprio campo', () => {
    const d = draftFromProfile(exampleProfile());
    expect(
      profileErrors(profileFromDraft({ ...d, 'camadas.minimaMm': '' })).has('camadas.minimaMm'),
    ).toBe(true);
    expect(profileErrors(profileFromDraft({ ...d, 'tela.fioMm': 'abc' })).has('tela.fioMm')).toBe(
      true,
    );
  });

  it('campo "a definir" vazio vira null e é aceito', () => {
    const d = draftFromProfile(exampleProfile());
    expect(profileErrors(profileFromDraft({ ...d, 'tela.larguraRoloMm': '' })).size).toBe(0);
    expect(profileErrors(profileFromDraft({ ...d, 'tela.larguraRoloMm': '1200' })).size).toBe(0);
  });
});
