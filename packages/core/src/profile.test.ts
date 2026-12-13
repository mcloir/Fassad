import { describe, expect, it } from 'vitest';
import { exampleProfile, profileSchema, thicknessParamsOf } from './profile';
import { profileErrors } from './project-file';

const withLayers = (c: Partial<ReturnType<typeof exampleProfile>['camadas']>) => {
  const p = exampleProfile();
  return { ...p, camadas: { ...p.camadas, ...c } };
};

describe('perfil de parâmetros', () => {
  it('o perfil de exemplo é válido e traz os valores do §5', () => {
    const p = exampleProfile();
    expect(profileSchema.safeParse(p).success).toBe(true);
    expect(thicknessParamsOf(p)).toEqual({ minLayerMm: 20, maxLayerMm: 50, maxTotalMm: 80 });
    expect(p.partida.padraoMm).toBe(150);
    expect(p.tela.limiteMm).toBe(50);
    expect(p.tela.afastamentoEntreTelasMm).toBeNull();
  });

  it('aceita os limites exatos: mínimo = máximo da camada = máximo total = alvo', () => {
    const p = withLayers({ minimaMm: 40, maximaMm: 40, totalMaximaMm: 40, finalAlvoMm: 40 });
    expect(profileErrors(p).size).toBe(0);
  });

  it('recusa mínimo acima do máximo da camada, com a mensagem no campo certo', () => {
    const e = profileErrors(withLayers({ minimaMm: 51 }));
    expect(e.get('camadas.maximaMm')).toMatch(/maior ou igual ao mínimo/);
    expect(e.get('camadas.minimaMm')).toMatch(/menor ou igual ao máximo/);
  });

  it('recusa máximo da camada acima do máximo total', () => {
    const e = profileErrors(withLayers({ maximaMm: 81, finalAlvoMm: 30 }));
    expect(e.get('camadas.totalMaximaMm')).toMatch(/máximo da camada/);
  });

  it('recusa camada final alvo fora do intervalo da camada (bordas exatas aceitas)', () => {
    expect(profileErrors(withLayers({ finalAlvoMm: 20 })).size).toBe(0);
    expect(profileErrors(withLayers({ finalAlvoMm: 50 })).size).toBe(0);
    expect(
      profileErrors(withLayers({ finalAlvoMm: 19.9 })).get('camadas.finalAlvoMm'),
    ).toBeTruthy();
    expect(
      profileErrors(withLayers({ finalAlvoMm: 50.1 })).get('camadas.finalAlvoMm'),
    ).toBeTruthy();
  });

  it('recusa zero, negativo, NaN e infinito onde a medida precisa ser positiva', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(profileErrors(withLayers({ minimaMm: bad })).has('camadas.minimaMm')).toBe(true);
    }
  });

  it('perda entre 0 e 100 %, inclusive', () => {
    const p = exampleProfile();
    const perda = (v: number) => profileErrors({ ...p, tela: { ...p.tela, perdaPct: v } });
    expect(perda(0).size).toBe(0);
    expect(perda(100).size).toBe(0);
    expect(perda(100.1).has('tela.perdaPct')).toBe(true);
    expect(perda(-0.1).has('tela.perdaPct')).toBe(true);
  });

  it('recusa nome vazio, com quebra de linha ou com caractere de direção de texto', () => {
    for (const nome of ['', '   ', 'a\nb', 'a\u202Eb']) {
      expect(profileErrors({ ...exampleProfile(), nome }).has('nome')).toBe(true);
    }
  });

  it('teto de medida do levantamento: positivo até 10.000 mm, ou vazio', () => {
    const p = exampleProfile();
    const teto = (v: number | null) =>
      profileErrors({ ...p, levantamento: { ...p.levantamento, medidaMaximaMm: v } }).has(
        'levantamento.medidaMaximaMm',
      );
    expect(teto(null)).toBe(false);
    expect(teto(0.01)).toBe(false);
    expect(teto(10_000)).toBe(false);
    for (const bad of [0, -1, 10_000.01, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(teto(bad)).toBe(true);
    }
  });

  it('perfil gravado antes do campo continua válido, sem teto', () => {
    const antigo: Record<string, unknown> = { ...exampleProfile() };
    delete antigo.levantamento;
    const r = profileSchema.safeParse(antigo);
    expect(r.success && r.data.levantamento).toEqual({
      medidaMaximaMm: null,
      faixaEstruturaMm: null,
      pontosMedicaoPadrao: exampleProfile().levantamento.pontosMedicaoPadrao,
    });
  });

  it('recusa campo desconhecido', () => {
    expect(profileSchema.safeParse({ ...exampleProfile(), extra: 1 }).success).toBe(false);
  });
});
