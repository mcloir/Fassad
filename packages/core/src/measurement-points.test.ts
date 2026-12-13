import { describe, expect, it } from 'vitest';
import {
  appliesTo,
  applicablePoints,
  legacyPoints,
  MAX_MEASUREMENT_POINTS,
  migrateProject,
  pointHeightMm,
  surveyPoints,
  surveyPointsFor,
  zoneEdgesMm,
} from './measurement-points';
import { buildSurface, columns, rows } from './surface';
import { checkProject, readProjectFile, writeProjectFile } from './project-file';
import { facadeQuantities } from './quantities';
import { exampleProfile } from './profile';
import { projectSchema, type Facade, type MeasurementPoint, type Point } from './model';
import { syntheticProject } from './samples/synthetic';

const wall: MeasurementPoint = { id: 'pa', nome: 'Alvenaria', alturaMm: 1400 };
const concrete: MeasurementPoint = { id: 'pc', nome: 'Concreto', alturaMm: 2500 };
const floor = { cotaMm: 3000, alturaMm: 3000 };

describe('aplicabilidade e altura', () => {
  it('o ponto se aplica se a cota cabe na altura do pavimento (igual aplica; +0,1 mm não)', () => {
    expect(appliesTo({ alturaMm: 2500 }, concrete)).toBe(true);
    expect(appliesTo({ alturaMm: 2499.9 }, concrete)).toBe(false);
    expect(appliesTo({ alturaMm: 100 }, legacyPoints()[0]!)).toBe(true);
  });

  it('altura = cota do piso + cota do ponto; legado = centro, com faixa de estrutura embaixo', () => {
    expect(pointHeightMm(floor, wall)).toBe(4400);
    expect(pointHeightMm(floor, legacyPoints()[0]!)).toBe(4500);
    const est = { id: 'estrutura', nome: 'E', alturaMm: null };
    expect(pointHeightMm(floor, est, 300)).toBe(3150);
    expect(pointHeightMm(floor, legacyPoints()[0]!, 300)).toBe(3000 + (300 + 3000) / 2);
  });

  it('zonas: limite no ponto médio entre cotas (1400 e 2500 dão 1950)', () => {
    expect(zoneEdgesMm(floor, [concrete, wall])).toEqual([4950]);
    expect(zoneEdgesMm({ cotaMm: 0, alturaMm: 2000 }, [wall, concrete])).toEqual([]);
  });

  it('pontos aplicáveis saem do mais baixo para o mais alto', () => {
    expect(applicablePoints([concrete, wall], floor).map((p) => p.id)).toEqual(['pa', 'pc']);
  });

  it('no levantamento legado só a alvenaria é colhida', () => {
    const both = [...legacyPoints(), { id: 'estrutura', nome: 'Estrutura', alturaMm: null }];
    expect(surveyPoints(both).map((p) => p.id)).toEqual(['alvenaria']);
    expect(surveyPointsFor([wall, concrete], { alturaMm: 2000 }).map((p) => p.id)).toEqual(['pa']);
  });
});

function numeric(over: Partial<Facade> = {}): Facade {
  const pm = [wall, concrete];
  const pts: Point[] = [];
  for (const a of ['a', 'b']) {
    for (const [id, m] of [
      ['pa', 190],
      ['pc', 200],
    ] as const) {
      pts.push({
        arameId: a,
        pavimentoId: 'p1',
        base: id,
        medidaMm: m,
        data: null,
        observacao: '',
      });
    }
  }
  return {
    id: 'f',
    nome: 'F',
    larguraMm: 1000,
    partidaMm: 150,
    pontosMedicao: pm,
    pavimentos: [{ id: 'p1', nome: 'P1', cotaMm: 0, alturaMm: 3000 }],
    arames: [
      { id: 'a', rotulo: 'A1', xMm: 0, travado: false },
      { id: 'b', rotulo: 'A2', xMm: 1000, travado: false },
    ],
    pontos: pts,
    vaos: [],
    juntasVerticaisMm: [],
    zonasTela: [],
    areas: [],
    ...over,
  };
}

describe('superfície com pontos de medição numéricos', () => {
  const profile = exampleProfile();

  it('cada zona usa a medida do seu ponto; limite em 1950 mm', () => {
    const s = buildSurface(numeric(), profile);
    const nx = columns(s);
    const at = (y: number) => {
      const r = s.ys.findIndex((v, i) => i < s.ys.length - 1 && v <= y && y < s.ys[i + 1]!);
      return { t: s.t[r * nx]!, point: s.pointIds[s.rowBase[r]!] };
    };
    expect(at(500)).toMatchObject({ point: 'pa' });
    expect(at(2500)).toMatchObject({ point: 'pc' });
    expect(rows(s)).toBeGreaterThan(0);
    // zona de baixo: t = 190 - 150 = 40; zona de cima: 200 - 150 = 50
    expect(at(500).t).toBeCloseTo(40, 9);
    expect(at(2500).t).toBeCloseTo(50, 9);
  });

  it('ponto sem medida deixa a zona sem dado, nunca zero', () => {
    const f = numeric();
    const pontos = f.pontos.filter((p) => p.base !== 'pc');
    const q = facadeQuantities(f, buildSurface({ ...f, pontos }, profile));
    expect(q.noDataM2).toBeGreaterThan(0);
    expect(q.noDataM2).toBeLessThan(q.coatableM2 + 1e-9);
  });

  it('ponto que não se aplica ao pavimento não tem zona: sem ponto, sem dado', () => {
    const f = numeric({ pavimentos: [{ id: 'p1', nome: 'P1', cotaMm: 0, alturaMm: 1000 }] });
    const s = buildSurface(f, profile);
    expect(Array.from(s.rowBase).every((v) => v === 255)).toBe(true);
    expect(facadeQuantities(f, s).noDataM2).toBeGreaterThan(0);
  });

  it('um ponto numérico no centro do pavimento = o legado', () => {
    const leg = numeric({
      pontosMedicao: legacyPoints(),
      pontos: numeric()
        .pontos.filter((p) => p.base === 'pa')
        .map((p) => ({ ...p, base: 'alvenaria' })),
    });
    const one = numeric({
      pontosMedicao: [{ id: 'pa', nome: 'A', alturaMm: 1500 }],
      pontos: numeric().pontos.filter((p) => p.base === 'pa'),
    });
    const a = facadeQuantities(leg, buildSurface(leg, profile));
    const b = facadeQuantities(one, buildSurface(one, profile));
    expect(b).toEqual(a);
  });
});

describe('esquema dos pontos de medição', () => {
  const valid = (pm: MeasurementPoint[], extra: Partial<Facade> = {}) => {
    const f = numeric({ pontosMedicao: pm, pontos: [], ...extra });
    const p = syntheticProject({ id: 'x', now: new Date('2026-01-01T00:00:00Z') });
    return projectSchema.safeParse({ ...p, fachadas: [f], cenarios: [] }).success;
  };
  const pt = (i: number, h: number | null): MeasurementPoint => ({
    id: `i${i}`,
    nome: `Ponto ${i}`,
    alturaMm: h,
  });

  it('1 a 8 pontos; 0 e 9 recusados', () => {
    expect(valid([pt(1, 100)])).toBe(true);
    expect(valid(Array.from({ length: MAX_MEASUREMENT_POINTS }, (_, i) => pt(i, 100 + i)))).toBe(
      true,
    );
    expect(valid([])).toBe(false);
    expect(valid(Array.from({ length: 9 }, (_, i) => pt(i, 100 + i)))).toBe(false);
  });

  it('nome de 40 caracteres aceito, 41 recusado; nome, id e cota repetidos recusados', () => {
    expect(valid([{ ...pt(1, 100), nome: 'a'.repeat(40) }])).toBe(true);
    expect(valid([{ ...pt(1, 100), nome: 'a'.repeat(41) }])).toBe(false);
    expect(valid([pt(1, 100), { ...pt(2, 200), nome: 'Ponto 1' }])).toBe(false);
    expect(valid([pt(1, 100), { ...pt(2, 200), id: 'i1' }])).toBe(false);
    expect(valid([pt(1, 100), pt(2, 100)])).toBe(false);
  });

  it('cota: 0, negativa e NaN recusadas; mistura de null com número recusada', () => {
    for (const h of [0, -1, Number.NaN]) expect(valid([pt(1, h)])).toBe(false);
    expect(valid([pt(1, null), pt(2, 100)])).toBe(false);
    expect(valid([pt(1, null), pt(2, null)])).toBe(true);
  });

  it('ponto aponta para ponto de medição que existe', () => {
    const f = numeric();
    const bad = { ...f, pontos: [{ ...f.pontos[0]!, base: 'zzz' }] };
    const p = syntheticProject({ id: 'x', now: new Date('2026-01-01T00:00:00Z') });
    expect(projectSchema.safeParse({ ...p, fachadas: [bad], cenarios: [] }).success).toBe(false);
  });
});

describe('migração do formato 1 para o 2', () => {
  const v1 = () => {
    const p = syntheticProject({ id: 'x', now: new Date('2026-01-01T00:00:00Z') });
    const raw = JSON.parse(JSON.stringify(p)) as { fachadas: Record<string, unknown>[] };
    for (const f of raw.fachadas) delete f.pontosMedicao;
    return raw;
  };

  it('sem faixa e sem medida de estrutura: 1 ponto legado, números idênticos', () => {
    const raw = v1();
    const text = JSON.stringify({ formato: 'fassad-projeto', versao: 1, projeto: raw });
    const r = readProjectFile(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const f = r.value.fachadas[0]!;
    expect(f.pontosMedicao).toEqual(legacyPoints());
    const original = syntheticProject({ id: 'x', now: new Date('2026-01-01T00:00:00Z') });
    const q = (p: typeof original) =>
      p.fachadas.map((x) => facadeQuantities(x, buildSurface(x, p.perfil)));
    expect(q(r.value)).toEqual(q(original));
  });

  it('com faixa de estrutura no perfil ou medida de estrutura: 2 pontos legados', () => {
    const raw = v1() as unknown as {
      perfil: { levantamento: { faixaEstruturaMm: number | null } };
      fachadas: Array<{ pontosMedicao?: unknown }>;
    };
    raw.perfil.levantamento.faixaEstruturaMm = 300;
    const out = migrateProject(raw) as { fachadas: Array<{ pontosMedicao: MeasurementPoint[] }> };
    expect(out.fachadas[0]!.pontosMedicao.map((p) => p.id)).toEqual(['alvenaria', 'estrutura']);
  });

  it('arquivo v1 que já traga pontosMedicao não é tocado; v3 é recusado', () => {
    const p = syntheticProject({ id: 'x', now: new Date('2026-01-01T00:00:00Z') });
    const text = writeProjectFile(p);
    expect(readProjectFile(text).ok).toBe(true);
    expect(JSON.parse(text).versao).toBe(2);
    expect(readProjectFile(text.replace('"versao": 2', '"versao": 3')).ok).toBe(false);
  });

  it('chaves hostis e estruturas estranhas não quebram a migração', () => {
    expect(migrateProject(null)).toBeNull();
    expect(migrateProject({ fachadas: 'x' })).toEqual({ fachadas: 'x' });
    const hostile = JSON.parse('{"fachadas":[{"__proto__":{"x":1},"pontos":[]}]}');
    expect(() => migrateProject(hostile)).not.toThrow();
    expect(checkProject({ __proto__: null, fachadas: [{}] }).ok).toBe(false);
  });
});
