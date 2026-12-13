import { describe, expect, it } from 'vitest';
import { percentDone, projectAlerts, surveyProgress } from './dashboard';
import { exampleProfile } from './profile';
import { syntheticProject } from './samples/synthetic';
import { buildSurface } from './surface';
import { facadeQuantities, type FacadeQuantities } from './quantities';
import type { Project } from './model';

const project = (): Project => syntheticProject({ id: 'p', now: new Date('2026-01-01T00:00:00Z') });

describe('percentDone', () => {
  it('arredonda, mas só tudo medido mostra 100; só tudo medido mostra 100; sem pontos, null', () => {
    expect(percentDone(996, 1000)).toBe(99);
    expect(percentDone(517, 528)).toBe(98);
    expect(percentDone(999, 1000)).toBe(99);
    expect(percentDone(1000, 1000)).toBe(100);
    expect(percentDone(0, 1000)).toBe(0);
    expect(percentDone(0, 0)).toBeNull();
    expect(percentDone(1, 2)).toBe(50);
  });
});

describe('surveyProgress', () => {
  it('conta pontos aplicáveis; ponto ausente ou sem medida fica de fora dos medidos', () => {
    const p = project();
    const f = p.fachadas[0]!;
    const prog = surveyProgress({ fachadas: [f] });
    expect(prog.total).toBe(f.arames.length * f.pavimentos.length);
    expect(prog.measured).toBe(f.pontos.filter((x) => x.medidaMm !== null).length);
    const emptied = { ...f, pontos: [] };
    expect(surveyProgress({ fachadas: [emptied] })).toMatchObject({ measured: 0, percent: 0 });
  });

  it('ponto de medição que não se aplica ao pavimento não conta', () => {
    const f = project().fachadas[0]!;
    const alto = {
      ...f,
      pontosMedicao: [{ id: 'x', nome: 'Alto', alturaMm: 99_000 }],
      pontos: [],
    };
    expect(surveyProgress({ fachadas: [alto] }).total).toBe(0);
  });
});

describe('projectAlerts', () => {
  const p = project();
  const f = p.fachadas[0]!;
  const base = facadeQuantities(f, buildSurface(f, p.perfil));
  const only = { fachadas: [f], perfil: p.perfil };
  const with_ = (over: Partial<FacadeQuantities>) =>
    projectAlerts(
      only,
      new Map([[f.id, { ...base, outM2: 0, infeasibleM2: 0, noDataM2: 0, ...over }]]),
    );
  const codes = (a: ReturnType<typeof projectAlerts>) => a.map((x) => x.code);

  it('área zero não alerta; qualquer área acima de zero alerta, no limite exato', () => {
    const none = codes(with_({}));
    expect(none).not.toContain('fora-do-admissivel');
    expect(none).not.toContain('tela-inviavel');
    expect(none).not.toContain('sem-dado');
    expect(codes(with_({ outM2: 0.01 }))).toContain('fora-do-admissivel');
    expect(codes(with_({ infeasibleM2: 0.01 }))).toContain('tela-inviavel');
    expect(codes(with_({ noDataM2: 0.01 }))).toContain('sem-dado');
  });

  it('malha grosseira só quando o passo usado passa do pedido', () => {
    const r = exampleProfile().calculo.resolucaoMm;
    expect(codes(with_({ resolutionMm: r }))).not.toContain('malha-grosseira');
    expect(codes(with_({ resolutionMm: r + 1 }))).toContain('malha-grosseira');
  });

  it('fachada que passou do orçamento e fachada sem arames', () => {
    expect(codes(projectAlerts(only, new Map([[f.id, null]])))).toContain('orcamento-estourado');
    const vazia = { ...f, arames: [] };
    expect(codes(projectAlerts({ ...only, fachadas: [vazia] }, new Map()))).toEqual([
      'fachada-incompleta',
    ]);
  });

  it('ordena pela gravidade: alta, média, informativa', () => {
    const a = with_({ outM2: 1, noDataM2: 1 });
    const sev = a.map((x) => x.severity);
    expect(sev).toEqual(
      [...sev].sort(
        (x, y) => ['alta', 'media', 'info'].indexOf(x) - ['alta', 'media', 'info'].indexOf(y),
      ),
    );
  });

  it('projeto vazio não gera alerta', () => {
    expect(projectAlerts({ fachadas: [], perfil: exampleProfile() }, new Map())).toEqual([]);
  });
});
