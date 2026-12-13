import { describe, expect, it } from 'vitest';
import type { Base, Facade, Opening, Point } from './model';
import { exampleProfile, type Profile } from './profile';
import { syntheticProject } from './samples/synthetic';
import { facadeQuantities, projectQuantities } from './quantities';
import { inspectAt } from './inspect';
import { planLayers } from './layers';
import {
  buildSurface,
  columns,
  facadeCellCap,
  KIND,
  PROJECT_CELL_CAP,
  rows,
  SurfaceBudgetError,
} from './surface';
import { checkProject, profileErrors } from './project-file';
import { legacyPoints } from './measurement-points';

/** Fachada de 1 m × 1 m (um pavimento) com dois arames, em x = 0 e x = 1000. */
function facade(over: Partial<Facade> = {}): Facade {
  return {
    id: 'f',
    nome: 'F',
    larguraMm: 1000,
    partidaMm: 150,
    pontosMedicao: legacyPoints(),
    pavimentos: [{ id: 'p1', nome: 'P1', cotaMm: 0, alturaMm: 1000 }],
    arames: [
      { id: 'a', rotulo: 'A1', xMm: 0, travado: false },
      { id: 'b', rotulo: 'A2', xMm: 1000, travado: false },
    ],
    pontos: [],
    vaos: [],
    juntasVerticaisMm: [],
    zonasTela: [],
    areas: [],
    ...over,
  };
}

const pt = (arameId: string, pavimentoId: string, base: Base, medidaMm: number | null): Point => ({
  arameId,
  pavimentoId,
  base,
  medidaMm,
  data: null,
  observacao: '',
});

/** Mesma espessura `t` (mm) em todos os pontos de alvenaria. */
const uniform = (t: number, over: Partial<Facade> = {}): Facade => {
  const f = facade(over);
  const pontos = f.arames.flatMap((a) =>
    f.pavimentos.map((p) => pt(a.id, p.id, 'alvenaria', t + 150)),
  );
  return { ...f, pontos };
};

/** Perfil de exemplo, sem faixa de estrutura (só alvenaria) a menos que o teste peça. */
const profile = (over: Partial<Profile['calculo']> = {}, band: number | null = null): Profile => {
  const p = exampleProfile();
  return {
    ...p,
    calculo: { ...p.calculo, resolucaoMm: 100, ...over },
    levantamento: { ...p.levantamento, faixaEstruturaMm: band },
  };
};

const quantities = (f: Facade, p = profile()) => facadeQuantities(f, buildSurface(f, p));

describe('classes nos limites exatos (mínimo 20, máximo 50, total 80)', () => {
  it.each([
    [19.99, 'cutM2'],
    [20, 'singleM2'],
    [50, 'singleM2'],
    [50.01, 'meshM2'],
    [80, 'meshM2'],
    [80.01, 'outM2'],
  ] as const)('t = %s mm cai em %s', (t, key) => {
    const q = quantities(uniform(t));
    expect(q[key]).toBeCloseTo(1, 9);
    expect(q.coatableM2).toBeCloseTo(1, 9);
    expect(q.noDataM2).toBe(0);
  });

  it('usa o valor de partida da fachada ou, sem ele, o do perfil', () => {
    const f = { ...uniform(40), partidaMm: null };
    const s = buildSurface(f, profile());
    expect(s.startMm).toBe(150);
    expect(s.t[0]).toBeCloseTo(40, 9);
  });
});

describe('argamassa, corte e tela por espessura', () => {
  it('camada única: volume = t × área', () => {
    expect(quantities(uniform(40)).mortarM3).toBeCloseTo(0.04, 9);
  });

  it('duas camadas: cheia = t − final alvo (30 mm), final = 30 mm, tela na área toda', () => {
    const q = quantities(uniform(60));
    expect(q.fillMortarM3).toBeCloseTo(0.03, 9);
    expect(q.finalMortarM3).toBeCloseTo(0.03, 9);
    expect(q.meshByThicknessM2).toBeCloseTo(1, 9);
    expect(q.infeasibleM2).toBe(0);
  });

  it('corte: volume até o mínimo de uma camada, inclusive com t negativo', () => {
    expect(quantities(uniform(10)).cutVolumeM3).toBeCloseTo(0.01, 9);
    expect(quantities(uniform(-5)).cutVolumeM3).toBeCloseTo(0.025, 9);
  });

  it('fora do admissível: área contada, sem argamassa', () => {
    const q = quantities(uniform(90));
    expect(q.outM2).toBeCloseTo(1, 9);
    expect(q.mortarM3).toBe(0);
  });

  it('cheia que não cabe no mínimo e no máximo de uma camada vira área sinalizada', () => {
    const p = profile();
    const tight = {
      ...p,
      camadas: { minimaMm: 25, maximaMm: 40, totalMaximaMm: 80, finalAlvoMm: 30 },
    };
    expect(quantities(uniform(41), tight).infeasibleM2).toBeCloseTo(1, 9);
    expect(quantities(uniform(60), tight).infeasibleM2).toBe(0);
  });
});

describe('interpolação bilinear', () => {
  it('varia linearmente entre os arames e classifica pelo centro da célula', () => {
    const f = facade();
    const withEnds = {
      ...f,
      pontos: [pt('a', 'p1', 'alvenaria', 170), pt('b', 'p1', 'alvenaria', 210)],
    };
    const s = buildSurface(withEnds, profile());
    expect(columns(s)).toBe(10);
    expect(s.t[0]).toBeCloseTo(22, 9); // x = 50: 20 + 40 × 0,05
    expect(s.t[9]).toBeCloseTo(58, 9);
    expect(s.t[7]).toBeCloseTo(50, 9); // x = 750: limite exato da camada única
    expect(s.kind[7]).toBe(KIND.single);
    expect(s.kind[8]).toBe(KIND.mesh);
  });

  it('interpola entre pavimentos pela altura do centro e mantém além dos centros', () => {
    const f = facade({
      pavimentos: [
        { id: 'p1', nome: 'P1', cotaMm: 0, alturaMm: 1000 },
        { id: 'p2', nome: 'P2', cotaMm: 1000, alturaMm: 1000 },
      ],
    });
    const pontos = ['a', 'b'].flatMap((w) => [
      pt(w, 'p1', 'alvenaria', 170),
      pt(w, 'p2', 'alvenaria', 190),
    ]);
    const s = buildSurface({ ...f, pontos }, profile());
    const nx = columns(s);
    expect(s.t[0]).toBeCloseTo(20, 9); // y = 50: abaixo do centro do 1º pavimento, mantém 20
    // centros dos pavimentos em y = 500 (t = 20) e y = 1500 (t = 40)
    expect(s.t[9 * nx]).toBeCloseTo(29, 9); // y = 950
    expect(s.t[10 * nx]).toBeCloseTo(31, 9); // y = 1050
    expect(s.t[19 * nx]).toBeCloseTo(40, 9); // y = 1950: acima do centro do último, mantém 40
  });

  it('não extrapola além dos arames das bordas', () => {
    const f = facade({
      arames: [
        { id: 'a', rotulo: 'A1', xMm: 200, travado: false },
        { id: 'b', rotulo: 'A2', xMm: 800, travado: false },
      ],
    });
    const pontos = [pt('a', 'p1', 'alvenaria', 190), pt('b', 'p1', 'alvenaria', 190)];
    const q = quantities({ ...f, pontos });
    expect(q.noDataM2).toBeCloseTo(0.4, 9);
    expect(q.singleM2).toBeCloseTo(0.6, 9);
    expect(q.coatableM2).toBeCloseTo(1, 9);
  });

  it('ponto sem medida deixa lacuna nas células que dependem dele, nunca zero', () => {
    const f = uniform(40);
    const pontos = f.pontos.map((p, i) => (i === 0 ? { ...p, medidaMm: null } : p));
    const q = quantities({ ...f, pontos });
    expect(q.noDataM2).toBeCloseTo(1, 9); // só há uma célula entre os dois arames
    expect(q.cutM2).toBe(0);
  });

  it('um arame só ou nenhum: tudo sem dado', () => {
    const one = uniform(40);
    const q1 = quantities({ ...one, arames: [one.arames[0]!] });
    expect(q1.noDataM2).toBeCloseTo(1, 9);
    expect(buildSurface({ ...one, arames: [] }, profile()).dataRangeMm).toBeNull();
  });
});

describe('faixa de estrutura', () => {
  const both = (alv: number, est: number): Facade => {
    const f = facade();
    const pontos = ['a', 'b'].flatMap((w) => [
      pt(w, 'p1', 'alvenaria', alv + 150),
      pt(w, 'p1', 'estrutura', est + 150),
    ]);
    const pontosMedicao = [
      ...legacyPoints(),
      { id: 'estrutura', nome: 'Estrutura', alturaMm: null },
    ];
    return { ...f, pontosMedicao, pontos };
  };

  it('usa a estrutura na faixa de baixo do pavimento e a alvenaria no resto', () => {
    const q = quantities(both(40, 10), profile({}, 300));
    expect(q.cutM2).toBeCloseTo(0.3, 9);
    expect(q.singleM2).toBeCloseTo(0.7, 9);
  });

  it('sem faixa no perfil, ignora a estrutura e avisa', () => {
    const f = both(40, 10);
    const s = buildSurface(f, profile());
    expect(s.ignoredStructure).toBe(true);
    expect(facadeQuantities(f, s).cutM2).toBe(0);
    expect(buildSurface(f, profile({}, 300)).ignoredStructure).toBe(false);
  });

  it('faixa maior que o pavimento cobre o pavimento todo', () => {
    expect(quantities(both(40, 10), profile({}, 5000)).cutM2).toBeCloseTo(1, 9);
  });
});

describe('vãos e pavimentos', () => {
  const opening: Opening = {
    id: 'v',
    nome: 'V',
    poligono: [
      { xMm: 200, yMm: 200 },
      { xMm: 400, yMm: 200 },
      { xMm: 400, yMm: 700 },
      { xMm: 200, yMm: 700 },
    ],
  };

  it('vão sai da área revestível e a soma das classes bate', () => {
    const q = quantities(uniform(40, { vaos: [opening] }));
    expect(q.openingM2).toBeCloseTo(0.1, 9);
    expect(q.coatableM2).toBeCloseTo(0.9, 9);
    const sum = q.cutM2 + q.singleM2 + q.meshM2 + q.outM2 + q.noDataM2;
    expect(sum).toBeCloseTo(q.coatableM2, 9);
  });

  it('vão que cobre a fachada inteira: nada a revestir', () => {
    const all: Opening = {
      ...opening,
      poligono: [
        { xMm: 0, yMm: 0 },
        { xMm: 1000, yMm: 0 },
        { xMm: 1000, yMm: 1000 },
        { xMm: 0, yMm: 1000 },
      ],
    };
    const q = quantities(uniform(40, { vaos: [all] }));
    expect(q.coatableM2).toBeCloseTo(0, 9);
    expect(q.openingM2).toBeCloseTo(1, 9);
  });

  it('soma dos pavimentos = fachada, e arames contados', () => {
    const f = uniform(40, {
      pavimentos: [
        { id: 'p1', nome: 'P1', cotaMm: 0, alturaMm: 600 },
        { id: 'p2', nome: 'P2', cotaMm: 600, alturaMm: 400 },
      ],
    });
    const q = quantities(f);
    const sum = q.floors.reduce((n, x) => n + x.coatableM2, 0);
    expect(sum).toBeCloseTo(q.coatableM2, 9);
    expect(q.floors.map((x) => x.coatableM2)).toEqual([
      expect.closeTo(0.6, 9),
      expect.closeTo(0.4, 9),
    ]);
    expect(q.wireCount).toBe(2);
    expect(q.wireLengthM).toBeCloseTo(2, 9);
  });

  it('fachada sem pavimentos: superfície vazia e quantitativos zerados', () => {
    const f = facade({ pavimentos: [] });
    const s = buildSurface(f, profile());
    expect(rows(s)).toBe(0);
    expect(facadeQuantities(f, s).coatableM2).toBe(0);
    expect(inspectAt(s, 10, 10)).toBeNull();
  });
});

describe('malha', () => {
  it('respeita o teto de células e informa o passo usado', () => {
    const f = uniform(40);
    const s = buildSurface(f, profile({ tetoCelulas: 25 }));
    expect(columns(s) * rows(s)).toBeLessThanOrEqual(25);
    expect(s.effectiveResolutionMm).toBeGreaterThan(100);
    expect(s.resolutionMm).toBe(100);
    expect(facadeQuantities(f, s).coatableM2).toBeCloseTo(1, 9);
  });

  it('passo minúsculo no perfil não trava: o teto vale', () => {
    const f = uniform(40, { larguraMm: 1_000_000 });
    const g = { ...f, arames: [f.arames[0]!, { ...f.arames[1]!, xMm: 1_000_000 }] };
    const s = buildSurface(g, profile({ resolucaoMm: 0.001, tetoCelulas: 10_000 }));
    expect(columns(s) * rows(s)).toBeLessThanOrEqual(10_000);
  });
});

describe('entrada hostil', () => {
  it('polígono côncavo (em L) por varredura: área exata', () => {
    const l: Opening = {
      id: 'l',
      nome: 'L',
      poligono: [
        { xMm: 0, yMm: 0 },
        { xMm: 600, yMm: 0 },
        { xMm: 600, yMm: 300 },
        { xMm: 300, yMm: 300 },
        { xMm: 300, yMm: 600 },
        { xMm: 0, yMm: 600 },
      ],
    };
    expect(quantities(uniform(40, { vaos: [l] })).openingM2).toBeCloseTo(0.27, 9);
  });

  it('milhares de vãos grandes e com muitos vértices estouram o orçamento, rápido', () => {
    const round = Array.from({ length: 200 }, (_, i) => ({
      xMm: 500 + 500 * Math.cos((2 * Math.PI * i) / 200),
      yMm: 500 + 500 * Math.sin((2 * Math.PI * i) / 200),
    }));
    const vaos = Array.from({ length: 5000 }, (_, i) => ({
      id: `v${i}`,
      nome: 'V',
      poligono: round,
    }));
    const t0 = Date.now();
    expect(() => buildSurface(uniform(40, { vaos }), profile())).toThrow(SurfaceBudgetError);
    expect(Date.now() - t0).toBeLessThan(2_000);
  });

  it('perfil com passo ou teto absurdos: o esquema recusa e o cálculo respeita o teto', () => {
    const p = exampleProfile();
    const bad = (calculo: Partial<Profile['calculo']>) =>
      profileErrors({ ...p, calculo: { ...p.calculo, ...calculo } });
    expect(bad({ resolucaoMm: 0.999 }).has('calculo.resolucaoMm')).toBe(true);
    expect(bad({ resolucaoMm: 1 }).size).toBe(0);
    expect(bad({ tetoCelulas: 4_000_000 }).size).toBe(0);
    expect(bad({ tetoCelulas: 4_000_001 }).has('calculo.tetoCelulas')).toBe(true);
    const wide = uniform(40, { larguraMm: 1_000_000 });
    const long = { ...wide, arames: [wide.arames[0]!, { ...wide.arames[1]!, xMm: 1_000_000 }] };
    const s = buildSurface(long, profile({ resolucaoMm: 1, tetoCelulas: 4_000_000 }));
    expect(columns(s) * rows(s)).toBeLessThanOrEqual(4_000_000);
  });

  it('o teto por fachada divide o do projeto e tem piso', () => {
    expect(facadeCellCap(1)).toBe(PROJECT_CELL_CAP);
    expect(facadeCellCap(50)).toBe(PROJECT_CELL_CAP / 50);
    expect(facadeCellCap(0)).toBe(PROJECT_CELL_CAP);
    expect(facadeCellCap(10_000_000)).toBe(10_000);
    const s = buildSurface(uniform(40), profile(), 25);
    expect(columns(s) * rows(s)).toBeLessThanOrEqual(25);
  });

  it('pavimentos sobrepostos ou na mesma cota são recusados pelo esquema', () => {
    const p = syntheticProject({ id: 'x', now: new Date('2026-12-12T12:00:00Z') });
    const f = p.fachadas[0]!;
    const dup = { ...f, pavimentos: [f.pavimentos[0]!, { ...f.pavimentos[0]!, id: 'dup' }] };
    expect(checkProject({ ...p, fachadas: [{ ...dup, pontos: [], arames: [] }] }).ok).toBe(false);
  });
});

describe('inspeção de ponto', () => {
  const f = uniform(60, {
    vaos: [
      {
        id: 'v',
        nome: 'V',
        poligono: [
          { xMm: 800, yMm: 800 },
          { xMm: 900, yMm: 800 },
          { xMm: 900, yMm: 900 },
          { xMm: 800, yMm: 900 },
        ],
      },
    ],
  });
  const s = buildSurface(f, profile());

  it('mostra medida, espessura, classe e camadas', () => {
    const r = inspectAt(s, 500, 500)!;
    expect(r.kind).toBe('layers-with-mesh');
    expect(r.thicknessMm).toBeCloseTo(60, 9);
    expect(r.measureMm).toBeCloseTo(210, 9);
    expect(r.plan?.layersMm).toEqual([expect.closeTo(30, 9), 30]);
    expect(r.plan?.meshFromFaceMm).toBe(15);
    expect(r.floorName).toBe('P1');
    expect(r.base).toBe('alvenaria');
  });

  it('vão e fora da fachada', () => {
    expect(inspectAt(s, 850, 850)?.kind).toBe('opening');
    expect(inspectAt(s, 850, 850)?.thicknessMm).toBeNull();
    expect(inspectAt(s, -1, 10)).toBeNull();
    expect(inspectAt(s, 10, 1000.1)).toBeNull();
    expect(inspectAt(s, 1000, 1000)).not.toBeNull();
  });

  it('corte informa quanto remover', () => {
    const cut = buildSurface(uniform(5), profile());
    expect(inspectAt(cut, 500, 500)?.cutDepthMm).toBeCloseTo(15, 9);
  });
});

describe('composição de camadas', () => {
  const params = { minLayerMm: 20, maxLayerMm: 50, maxTotalMm: 80, finalTargetMm: 30 };
  it('limites exatos', () => {
    expect(planLayers(19.99, params).kind).toBe('cut');
    expect(planLayers(20, params)).toMatchObject({ layersMm: [20], mesh: false, feasible: true });
    expect(planLayers(50, params).mesh).toBe(false);
    expect(planLayers(50.01, params)).toMatchObject({ mesh: true, feasible: true });
    expect(planLayers(80, params).layersMm).toEqual([50, 30]);
    expect(planLayers(80.01, params)).toMatchObject({ kind: 'out-of-range', layersMm: [] });
  });
});

describe('projeto sintético inteiro', () => {
  const project = syntheticProject({ id: 'ex', now: new Date('2026-12-12T12:00:00Z') });

  it('as áreas das classes somam a área revestível, em cada fachada e pavimento', () => {
    expect(checkProject(project).ok).toBe(true);
    const all = projectQuantities(project, (f) => buildSurface(f, project.perfil));
    for (const q of [...all.facades, ...all.facades.flatMap((x) => x.floors)]) {
      const sum = q.cutM2 + q.singleM2 + q.meshM2 + q.outM2 + q.noDataM2;
      expect(sum).toBeCloseTo(q.coatableM2, 6);
      expect(q.coatableM2 + q.openingM2).toBeGreaterThan(0);
    }
    const parts = all.facades.reduce((n, q) => n + q.coatableM2, 0);
    expect(all.total.coatableM2).toBeCloseTo(parts, 9);
    expect(all.wireCount).toBeGreaterThan(0);
  });

  it('o que a tela mostra fecha: pavimentos somam a fachada e as camadas somam a argamassa', () => {
    const all = projectQuantities(project, (f) => buildSurface(f, project.perfil));
    for (const q of all.facades) {
      for (const key of ['coatableM2', 'cutM2', 'meshM2', 'mortarM3', 'openingM2'] as const) {
        expect(q.floors.reduce((n, x) => n + x[key], 0)).toBeCloseTo(q[key], 6);
      }
    }
    for (const b of [...all.facades, all.total]) {
      expect(b.singleMortarM3 + b.fillMortarM3 + b.finalMortarM3).toBeCloseTo(b.mortarM3, 6);
    }
    expect(all.facades.reduce((n, q) => n + q.mortarM3, 0)).toBeCloseTo(all.total.mortarM3, 6);
  });

  it('o gerador mostra as quatro classes (há corte, tela e fora do admissível)', () => {
    const all = projectQuantities(project, (f) => buildSurface(f, project.perfil));
    expect(all.total.cutM2).toBeGreaterThan(0);
    expect(all.total.singleM2).toBeGreaterThan(0);
    expect(all.total.meshM2).toBeGreaterThan(0);
    expect(all.total.noDataM2).toBeGreaterThan(0);
  });

  it('constrói todas as superfícies em tempo razoável', () => {
    const t0 = Date.now();
    projectQuantities(project, (f) => buildSurface(f, project.perfil));
    expect(Date.now() - t0).toBeLessThan(2_000);
  });
});
