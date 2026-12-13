import { describe, expect, it } from 'vitest';
import type { Area, Facade, Project } from './model';
import { projectSchema } from './model';
import { suggestPlane, suggestScenario } from './optimize';
import { exampleProfile, profileSchema, type Profile } from './profile';
import { removeFacade } from './project';
import { syntheticProject } from './samples/synthetic';
import {
  compareQuantities,
  duplicateScenario,
  effectiveDelta,
  evaluateFacade,
  GAP,
  newScenario,
  putScenarioFacade,
  scenarioFacade,
  thicknessDiff,
} from './scenario';
import { legacyPoints } from './measurement-points';

/** Fachada de 2 m com `ts.length` pavimentos de 1 m, dois arames; `ts[i]` é a espessura do pavimento i. */
function facade(ts: number[], over: Partial<Facade> = {}): Facade {
  const pavimentos = ts.map((_, i) => ({
    id: `p${i}`,
    nome: `P${i}`,
    cotaMm: i * 1000,
    alturaMm: 1000,
  }));
  const arames = [
    { id: 'a', rotulo: 'A1', xMm: 0, travado: false },
    { id: 'b', rotulo: 'A2', xMm: 2000, travado: false },
  ];
  const pontos = ts.flatMap((t, i) =>
    arames.map((w) => ({
      arameId: w.id,
      pavimentoId: `p${i}`,
      base: 'alvenaria' as const,
      medidaMm: t + 150,
      data: null,
      observacao: '',
    })),
  );
  return {
    id: 'f',
    nome: 'F',
    larguraMm: 2000,
    partidaMm: 150,
    pontosMedicao: legacyPoints(),
    pavimentos,
    arames,
    pontos,
    vaos: [],
    juntasVerticaisMm: [],
    zonasTela: [],
    areas: [],
    ...over,
  };
}

const profile = (otimizacao: Partial<Profile['otimizacao']> = {}): Profile => {
  const p = exampleProfile();
  return {
    ...p,
    calculo: { ...p.calculo, resolucaoMm: 100 },
    levantamento: { ...p.levantamento, faixaEstruturaMm: null },
    otimizacao: { ...p.otimizacao, ...otimizacao },
  };
};
const weights = {
  pesoVolume: 1,
  pesoCorte: 100,
  pesoTela: 1,
  passoMm: 5,
  deltaMinMm: -20,
  deltaMaxMm: 40,
};

const rect = (x0: number, y0: number, x1: number, y1: number) => [
  { xMm: x0, yMm: y0 },
  { xMm: x1, yMm: y0 },
  { xMm: x1, yMm: y1 },
  { xMm: x0, yMm: y1 },
];
const area = (id: string, tipo: Area['tipo'], poligono: Area['poligono']): Area => ({
  id,
  nome: id,
  tipo,
  origem: 'manual',
  travado: false,
  poligono,
});
const scenario = (
  facadeId: string,
  entry: Partial<{
    deltaMm: number;
    deltasPavimento: Array<{ pavimentoId: string; deltaMm: number }>;
    areas: Area[];
  }> = {},
) => ({
  id: 's1',
  nome: 'S',
  observacao: '',
  origem: 'levantamento' as const,
  fachadas: [{ fachadaId: facadeId, deltaMm: 0, deltasPavimento: [], areas: [], ...entry }],
});

describe('plano de acabamento deslocado (Δ)', () => {
  it("Δ soma à medida (t' = t + Δ) e o ajuste do pavimento soma ao da fachada", () => {
    const f = facade([40, 40]);
    const sc = scenario('f', {
      deltaMm: 10,
      deltasPavimento: [{ pavimentoId: 'p1', deltaMm: -4 }],
    });
    const shifted = scenarioFacade(f, sc);
    expect(shifted.pontos.filter((p) => p.pavimentoId === 'p0')[0]!.medidaMm).toBe(200);
    expect(shifted.pontos.filter((p) => p.pavimentoId === 'p1')[0]!.medidaMm).toBe(196);
    expect(effectiveDelta(sc.fachadas[0], 'p1')).toBe(6);
    expect(effectiveDelta(undefined, 'p1')).toBe(0);
    expect(f.pontos[0]!.medidaMm).toBe(190);
  });

  it('sem cenário é o levantamento; sem entrada, Δ = 0 e sem áreas de decisão', () => {
    const f = facade([40], { areas: [area('x', 'tela', rect(0, 0, 500, 500))] });
    expect(scenarioFacade(f, null)).toBe(f);
    const empty = { ...scenario('outra'), fachadas: [] };
    expect(scenarioFacade(f, empty).areas).toEqual([]);
  });

  it('Δ muda a classe nos limites exatos: 49,99 → 50 (única), 50 → 50,01 (tela)', () => {
    const f = facade([49.99]);
    const q = (d: number) => evaluateFacade(f, scenario('f', { deltaMm: d }), profile()).q;
    expect(q(0).singleM2).toBeCloseTo(2, 9);
    expect(q(0.01).singleM2).toBeCloseTo(2, 9);
    expect(q(0.02).meshM2).toBeCloseTo(2, 9);
  });
});

describe('lacunas entre o que o levantamento exige e o que o cenário decide', () => {
  const gaps = (f: Facade, sc = scenario(f.id)) => evaluateFacade(f, sc, profile()).gaps;

  it('corte não marcado: todo o corte aponta; marcar metade deixa a outra metade', () => {
    const f = facade([10]);
    expect(gaps(f).areaM2[GAP.cutMissing]).toBe(2);
    const half = scenario('f', { areas: [area('c', 'corte', rect(0, 0, 1000, 1000))] });
    const g = gaps(f, half);
    expect(g.areaM2[GAP.cutMissing]).toBe(1);
    expect(g.regions[0]).toMatchObject({ kind: GAP.cutMissing, areaM2: 1 });
    expect(g.regions[0]!.poligono[0]).toEqual({ xMm: 1000, yMm: 0 });
  });

  it('tela não marcada onde a espessura exige; tela desenhada ou zona de projeto resolvem', () => {
    const f = facade([60]);
    expect(gaps(f).areaM2[GAP.meshMissing]).toBe(2);
    const drawn = scenario('f', { areas: [area('t', 'tela', rect(0, 0, 2000, 1000))] });
    expect(gaps(f, drawn).areaM2[GAP.meshMissing]).toBe(0);
    const zone = facade([60], {
      zonasTela: [{ id: 'z', nome: 'Z', poligono: rect(0, 0, 2000, 1000) }],
    });
    expect(gaps(zone).areaM2[GAP.meshMissing]).toBe(0);
  });

  it('fora do admissível sempre aponta, mesmo com áreas marcadas', () => {
    const f = facade([85]);
    const sc = scenario('f', { areas: [area('t', 'tela', rect(0, 0, 2000, 1000))] });
    expect(gaps(f, sc).areaM2[GAP.outOfRange]).toBe(2);
  });

  it('corte e tela sobrando: marcados onde a espessura não exige', () => {
    const f = facade([40]);
    const sc = scenario('f', {
      areas: [
        area('c', 'corte', rect(0, 0, 1000, 1000)),
        area('t', 'tela', rect(1000, 0, 2000, 1000)),
      ],
    });
    const g = gaps(f, sc);
    expect(g.areaM2[GAP.cutExtra]).toBe(1);
    expect(g.areaM2[GAP.meshExtra]).toBe(1);
  });

  it('decisão completa: nenhuma lacuna; vão e sem dado não contam', () => {
    const f = facade([60], { vaos: [{ id: 'v', nome: 'V', poligono: rect(0, 0, 500, 500) }] });
    const sc = scenario('f', { areas: [area('t', 'tela', rect(0, 0, 2000, 1000))] });
    const g = gaps(f, sc);
    expect(Object.values(g.areaM2).every((v) => v === 0)).toBe(true);
    expect(g.regions).toEqual([]);
  });
});

describe('comparação', () => {
  it('diferença de quantitativos e mapa de diferenças (a − b)', () => {
    const f = facade([40]);
    const a = evaluateFacade(f, scenario('f', { deltaMm: 10 }), profile());
    const b = evaluateFacade(f, null, profile());
    const diffs = compareQuantities(a, b);
    expect(diffs.find((d) => d.key === 'mortarM3')).toEqual({
      key: 'mortarM3',
      a: 0.1,
      b: 0.08,
      diff: 0.02,
    });
    const map = thicknessDiff(a.surface, b.surface)!;
    expect(map.maxAbsMm).toBeCloseTo(10, 9);
    expect(map.classChangedM2).toBe(0);
    const over = evaluateFacade(f, scenario('f', { deltaMm: 11 }), profile());
    expect(thicknessDiff(over.surface, b.surface)!.classChangedM2).toBe(2);
  });

  it('o cenário sem Δ nem áreas dá os mesmos totais do levantamento', () => {
    const f = facade([40, 60]);
    const base = evaluateFacade(f, null, profile());
    const same = evaluateFacade(f, scenario('f'), profile());
    expect(same.q).toEqual(base.q);
    expect(same.mesh).toEqual(base.mesh);
  });
});

describe('operações de cenário', () => {
  const project = (): Project =>
    syntheticProject({ id: 'x', now: new Date('2026-11-22T12:00:00Z') });

  it('novo cenário copia as áreas das fachadas; duplicar copia fundo', () => {
    const p = project();
    const f0 = { ...p.fachadas[0]!, areas: [area('a', 'tela', rect(0, 0, 1000, 1000))] };
    const sc = newScenario({ ...p, fachadas: [f0] }, { id: 'n', nome: 'N' });
    expect(sc.fachadas[0]!.areas).toEqual(f0.areas);
    expect(sc.fachadas[0]!.areas[0]).not.toBe(f0.areas[0]);
    const copy = duplicateScenario(sc, { id: 'd', nome: 'D' });
    expect(copy.origem).toBe('duplicado');
    copy.fachadas[0]!.areas[0]!.poligono[0]!.xMm = 99;
    expect(sc.fachadas[0]!.areas[0]!.poligono[0]!.xMm).toBe(0);
    expect(putScenarioFacade(sc, { ...sc.fachadas[0]!, deltaMm: 5 }).fachadas[0]!.deltaMm).toBe(5);
  });

  it('o esquema rejeita entrada de fachada inexistente ou repetida e área fora da fachada', () => {
    const p = project();
    const f = p.fachadas[0]!;
    const ok = scenario(f.id);
    const parse = (c: unknown) => projectSchema.safeParse({ ...p, cenarios: [c] }).success;
    expect(parse(ok)).toBe(true);
    expect(parse(scenario('nao-existe'))).toBe(false);
    expect(parse({ ...ok, fachadas: [ok.fachadas[0], ok.fachadas[0]] })).toBe(false);
    expect(
      parse(scenario(f.id, { areas: [area('x', 'corte', rect(0, 0, f.larguraMm + 1, 100))] })),
    ).toBe(false);
    expect(parse(scenario(f.id, { deltaMm: 1_001 }))).toBe(false);
    expect(parse(scenario(f.id, { deltasPavimento: [{ pavimentoId: 'sumiu', deltaMm: 3 }] }))).toBe(
      true,
    );
  });

  it('apagar a fachada tira as entradas dos cenários (o projeto segue válido)', () => {
    const p = project();
    const f = p.fachadas[0]!;
    const withScenario = { ...p, cenarios: [scenario(f.id)] };
    const after = removeFacade(withScenario, f.id, new Date('2026-11-23T12:00:00Z'));
    expect(after.cenarios[0]!.fachadas).toEqual([]);
    expect(projectSchema.safeParse(after).success).toBe(true);
  });
});

describe('plano de acabamento ótimo', () => {
  it('sem pesos, passo ou faixa no perfil: não roda e diz o que falta', () => {
    const r = suggestPlane(facade([40]), profile());
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain('peso do volume');
    const bad = suggestPlane(facade([40]), profile({ ...weights, deltaMinMm: 10, deltaMaxMm: 0 }));
    expect(bad).toEqual({ ok: false, error: 'O deslocamento mínimo passa do máximo.' });
    const many = suggestPlane(facade([40]), profile({ ...weights, passoMm: 0.01 }));
    expect(many.ok).toBe(false);
    // tolerância enorme com passo pequeno: recusa sem alocar
    const t0 = Date.now();
    const huge = suggestPlane(
      facade([40]),
      profile({ ...weights, passoMm: 0.1, deltaMinMm: 0, deltaMaxMm: 1, toleranciaPrumoMm: 1000 }),
    );
    expect(huge.ok).toBe(false);
    expect(Date.now() - t0).toBeLessThan(200);
    expect(
      profileSchema.safeParse({
        ...profile(),
        otimizacao: { ...profile().otimizacao, passoMm: 0.0001 },
      }).success,
    ).toBe(false);
  });

  it('t = 15 mm (corte): sobe o plano até a espessura mínima, sem passar', () => {
    const r = suggestPlane(facade([15]), profile(weights));
    expect(r).toMatchObject({ ok: true, value: { deltaMm: 5, outM2: 0 } });
  });

  it('t = 85 mm (acima do total): desce até caber', () => {
    const r = suggestPlane(facade([85]), profile(weights));
    expect(r).toMatchObject({ ok: true, value: { deltaMm: -20, outM2: 0 } });
    const hi = suggestPlane(facade([85]), profile({ ...weights, deltaMinMm: -4, deltaMaxMm: -2 }));
    expect(hi).toMatchObject({ ok: true, value: { deltaMm: -4, outM2: 2 } });
    if (hi.ok) expect(hi.value.warnings.join(' ')).toContain('acima do máximo total');
  });

  it('empate no custo escolhe o de menor |Δ|', () => {
    const r = suggestPlane(
      facade([40]),
      profile({ ...weights, pesoVolume: 0, deltaMinMm: -5, deltaMaxMm: 5 }),
    );
    expect(r).toMatchObject({ ok: true, value: { deltaMm: 0 } });
  });

  it('por pavimento: cada um ajusta dentro da tolerância e o custo não piora', () => {
    const f = facade([15, 45]);
    const flat = suggestPlane(f, profile(weights));
    const per = suggestPlane(f, profile({ ...weights, toleranciaPrumoMm: 10 }));
    expect(flat.ok && per.ok).toBe(true);
    if (flat.ok && per.ok) {
      expect(per.value.cost).toBeLessThanOrEqual(flat.value.cost + 1e-9);
      for (const d of per.value.deltasPavimento)
        expect(Math.abs(d.deltaMm)).toBeLessThanOrEqual(10);
      expect(per.value.deltasPavimento.length).toBeGreaterThan(0);
    }
  });

  it('orçamento acumulado: acabado o orçamento, recusa em vez de varrer', () => {
    const budget = { left: 10 };
    expect(suggestPlane(facade([40]), profile(weights), undefined, budget)).toMatchObject({
      ok: false,
    });
    const roomy = { left: 1_000_000 };
    expect(suggestPlane(facade([40]), profile(weights), undefined, roomy).ok).toBe(true);
    expect(roomy.left).toBeLessThan(1_000_000);
  });

  it('sem medidas: não sugere', () => {
    expect(suggestPlane(facade([40], { pontos: [] }), profile(weights))).toMatchObject({
      ok: false,
    });
  });

  it('a sugestão vira um cenário válido, com Δ e áreas de corte e tela', () => {
    const p = project();
    const prof = { ...p.perfil, otimizacao: { ...p.perfil.otimizacao, ...weights } };
    let n = 0;
    const r = suggestScenario(
      { ...p, perfil: prof },
      { id: 'sug', nome: 'Sugestão', newId: () => `id${n++}` },
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.scenario.origem).toBe('sugestao');
      expect(r.value.notes).toHaveLength(p.fachadas.length);
      const parsed = projectSchema.safeParse({ ...p, perfil: prof, cenarios: [r.value.scenario] });
      expect(parsed.success).toBe(true);
    }
    const none = suggestScenario(p, { id: 's', nome: 'S', newId: () => 'x' });
    expect(none.ok).toBe(false);
  });

  function project(): Project {
    return syntheticProject({ id: 'x', now: new Date('2026-11-22T12:00:00Z') });
  }
});
