import { describe, expect, it } from 'vitest';
import { acceptAuto, autoAreas, putArea, removeArea } from './areas';
import { meshQuantity, projectBands, sumMesh } from './mesh';
import type { Area, Facade } from './model';
import { exampleProfile, type Profile } from './profile';
import { syntheticProject } from './samples/synthetic';
import { buildSurface, KIND } from './surface';
import { projectSchema } from './model';
import { legacyPoints } from './measurement-points';

/** Fachada de 2 m × 1 m (um pavimento), dois arames, espessura uniforme `t` de alvenaria. */
function facade(t: number, over: Partial<Facade> = {}): Facade {
  const pt = (arameId: string) => ({
    arameId,
    pavimentoId: 'p1',
    base: 'alvenaria' as const,
    medidaMm: t + 150,
    data: null,
    observacao: '',
  });
  return {
    id: 'f',
    nome: 'F',
    larguraMm: 2000,
    partidaMm: 150,
    pontosMedicao: legacyPoints(),
    pavimentos: [{ id: 'p1', nome: 'P1', cotaMm: 0, alturaMm: 1000 }],
    arames: [
      { id: 'a', rotulo: 'A1', xMm: 0, travado: false },
      { id: 'b', rotulo: 'A2', xMm: 2000, travado: false },
    ],
    pontos: [pt('a'), pt('b')],
    vaos: [],
    juntasVerticaisMm: [],
    zonasTela: [],
    areas: [],
    ...over,
  };
}

const profile = (tela: Partial<Profile['tela']> = {}): Profile => {
  const p = exampleProfile();
  return {
    ...p,
    calculo: { ...p.calculo, resolucaoMm: 100 },
    levantamento: { ...p.levantamento, faixaEstruturaMm: null },
    tela: { ...p.tela, ...tela },
  };
};

const rect = (x0: number, y0: number, x1: number, y1: number) => [
  { xMm: x0, yMm: y0 },
  { xMm: x1, yMm: y0 },
  { xMm: x1, yMm: y1 },
  { xMm: x0, yMm: y1 },
];
const drawn = (id: string, tipo: Area['tipo'], poligono: Area['poligono']): Area => ({
  id,
  nome: id,
  tipo,
  origem: 'manual',
  travado: false,
  poligono,
});
const mesh = (f: Facade, p = profile()) => meshQuantity(f, buildSurface(f, p), p);

describe('quantitativo de tela', () => {
  it('classe "camadas com tela" (t = 60 mm): a fachada toda, sem desenho', () => {
    const q = mesh(facade(60));
    expect(q.classificacaoM2).toBe(2);
    expect(q.liquidaM2).toBe(2);
    expect(q.faltando).toContain('largura do rolo');
  });

  it('sem classe de tela (t = 40 mm): só entra o que é desenhado, e uma área sobreposta não conta duas vezes', () => {
    const f = facade(40, {
      areas: [
        drawn('a1', 'tela', rect(0, 0, 1000, 1000)),
        drawn('a2', 'tela', rect(500, 0, 1500, 1000)),
      ],
    });
    expect(mesh(f).desenhadaM2).toBe(1.5);
  });

  it('o que a classificação já cobre não é contado de novo pela zona nem pela área desenhada', () => {
    const f = facade(60, {
      zonasTela: [{ id: 'z', nome: 'Z', poligono: rect(0, 0, 1000, 500) }],
      areas: [drawn('a', 'tela', rect(0, 0, 2000, 1000))],
    });
    const q = mesh(f);
    expect([q.classificacaoM2, q.projetoM2, q.desenhadaM2, q.liquidaM2]).toEqual([2, 0, 0, 2]);
  });

  it('vão nunca entra na tela, nem o desenhado sobre ele', () => {
    const f = facade(40, {
      vaos: [{ id: 'v', nome: 'V', poligono: rect(0, 0, 1000, 1000) }],
      areas: [drawn('a', 'tela', rect(0, 0, 2000, 1000))],
    });
    expect(mesh(f).desenhadaM2).toBe(1);
  });

  it('fontes somam a líquida (zona de projeto + desenhada que não se sobrepõem)', () => {
    const f = facade(40, {
      zonasTela: [{ id: 'z', nome: 'Z', poligono: rect(0, 0, 1000, 1000) }],
      areas: [drawn('a', 'tela', rect(1000, 0, 2000, 500))],
    });
    const q = mesh(f);
    expect([q.projetoM2, q.desenhadaM2, q.liquidaM2]).toEqual([1, 0.5, 1.5]);
  });

  it('transpasse, perda e rolos vêm do perfil; sem parâmetro, o fator não se aplica', () => {
    const f = facade(60);
    const full = mesh(
      f,
      profile({
        larguraRoloMm: 1000,
        afastamentoEntreTelasMm: 100,
        perdaPct: 10,
        comprimentoRoloMm: 5000,
      }),
    );
    // 2 m² × 1000/900 × 1,10 = 2,44 m²; metros = 2,44 ÷ 1 m; rolos = teto(2,44 ÷ 5)
    expect(full.brutaM2).toBe(2.44);
    expect(full.metrosLineares).toBe(2.44);
    expect(full.rolos).toBe(1);
    expect(full.faltando).toEqual([]);
    const none = mesh(f);
    expect(none.brutaM2).toBe(2);
    expect(none.rolos).toBeNull();
  });

  it('rolos: limite exato (5 m lineares em rolo de 5 m = 1; um pouco mais = 2)', () => {
    const f = facade(60, { larguraMm: 2000 });
    const p = profile({
      larguraRoloMm: 400,
      comprimentoRoloMm: 5000,
      afastamentoEntreTelasMm: null,
      perdaPct: null,
    });
    expect(mesh(f, p).metrosLineares).toBe(5);
    expect(mesh(f, p).rolos).toBe(1);
    const p2 = profile({
      larguraRoloMm: 399,
      comprimentoRoloMm: 5000,
      afastamentoEntreTelasMm: null,
      perdaPct: null,
    });
    expect(mesh(f, p2).rolos).toBe(2);
  });

  it('transpasse igual ou maior que a largura do rolo é ignorado (sem divisão por zero)', () => {
    const q = mesh(facade(60), profile({ larguraRoloMm: 100, afastamentoEntreTelasMm: 100 }));
    expect(q.brutaM2).toBe(2);
  });

  it('faixas de projeto do perfil geram bandas nas linhas de piso, cortadas à fachada', () => {
    const f = syntheticProject({ id: 'x', now: new Date('2026-11-22T12:00:00Z') }).fachadas[0]!;
    const p = {
      ...exampleProfile(),
      tela: {
        ...exampleProfile().tela,
        faixas: { fundoVigaMm: 200, topoVigaMm: null, eixoLajeMm: 100, pilarMm: null },
      },
    };
    const bands = projectBands(f, p);
    expect(bands).toHaveLength((f.pavimentos.length - 1) * 2);
    expect(projectBands(f, exampleProfile())).toHaveLength(0);
  });

  it('soma de fachadas: líquida soma, rolos pelo total', () => {
    const p = profile({ larguraRoloMm: 1000, comprimentoRoloMm: 3000 });
    const a = mesh(facade(60), p);
    const total = sumMesh([a, a], p);
    expect(total.liquidaM2).toBe(4);
    expect(total.rolos).toBe(2);
  });
});

describe('áreas automáticas e desenhadas', () => {
  it('regiões retangulares fundidas: fachada uniforme vira uma região só, com a área certa', () => {
    const r = autoAreas(buildSurface(facade(40), profile()));
    expect(r.areas).toHaveLength(1);
    expect(r.areas[0]).toMatchObject({ tipo: 'cheia', areaM2: 2 });
    expect(r.truncated).toBe(false);
  });

  it('classe fora do admissível e sem dado não viram área', () => {
    expect(autoAreas(buildSurface(facade(90), profile())).areas).toHaveLength(0);
    expect(autoAreas(buildSurface(facade(40, { pontos: [] }), profile())).areas).toHaveLength(0);
  });

  it('a soma das regiões automáticas por classe = a área da classe na malha', () => {
    const f = syntheticProject({ id: 'x', now: new Date('2026-11-22T12:00:00Z') }).fachadas[0]!;
    const s = buildSurface(f, exampleProfile());
    const r = autoAreas(s);
    let cells = 0;
    for (let i = 0; i < s.kind.length; i++)
      if (([KIND.cut, KIND.single, KIND.mesh] as number[]).includes(s.kind[i]!)) cells++;
    expect(cells).toBeGreaterThan(0);
    const total = r.areas.reduce((a, x) => a + x.areaM2, 0);
    expect(total).toBeGreaterThan(0);
    if (!r.truncated) {
      const q = meshQuantity(f, s, exampleProfile());
      const tela = r.areas.filter((a) => a.tipo === 'tela').reduce((a, x) => a + x.areaM2, 0);
      expect(tela).toBeCloseTo(q.classificacaoM2, 1);
    }
  });

  it('aceitar vira área editável; travada não muda nem some, e destrava', () => {
    const f = facade(40);
    const auto = autoAreas(buildSurface(f, profile())).areas[0]!;
    const withArea = acceptAuto(f, auto, 'n1');
    expect(withArea.areas).toHaveLength(1);
    expect(withArea.areas[0]).toMatchObject({ origem: 'automatica', tipo: 'cheia' });
    const locked = putArea(withArea, { ...withArea.areas[0]!, travado: true });
    expect(removeArea(locked, 'n1').areas).toHaveLength(1);
    const edited = putArea(locked, { ...locked.areas[0]!, nome: 'Outro', tipo: 'corte' });
    expect(edited.areas[0]).toMatchObject({ nome: 'Cheia 1', tipo: 'cheia', travado: true });
    const unlocked = putArea(locked, { ...locked.areas[0]!, travado: false });
    expect(removeArea(unlocked, 'n1').areas).toHaveLength(0);
  });
});

describe('ids de áreas', () => {
  it('o esquema rejeita duas áreas com o mesmo id', () => {
    const p = syntheticProject({ id: 'x', now: new Date('2026-11-22T12:00:00Z') });
    const a = drawn('dup', 'tela', rect(0, 0, 1000, 1000));
    const f = { ...p.fachadas[0]!, areas: [a, { ...a, nome: 'outra' }] };
    expect(projectSchema.safeParse({ ...p, fachadas: [f] }).success).toBe(false);
    expect(projectSchema.safeParse({ ...p, fachadas: [{ ...f, areas: [a] }] }).success).toBe(true);
  });
});
