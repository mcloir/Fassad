import { describe, expect, it } from 'vitest';
import type { MeasuredPoint } from './critical-point';
import { facadeExtremes, rankExtremes } from './extremes';
import type { Facade } from './model';
import { exampleProfile } from './profile';
import { legacyPoints } from './measurement-points';

const pt = (i: number, tMm: number, over: Partial<MeasuredPoint> = {}): MeasuredPoint => ({
  arameId: `w${i}`,
  pavimentoId: 'p0',
  base: 'alvenaria',
  xMm: i * 1000,
  cotaMm: 0,
  yMm: 500,
  medidaMm: tMm + 150,
  tMm,
  ...over,
});

const ids = (r: ReturnType<typeof rankExtremes>, kind: string) =>
  r.filter((x) => x.kind === kind).map((x) => `${x.point.arameId}:${x.order}`);

describe('rankExtremes', () => {
  it('pega os 3 de menor e os 3 de maior espessura, do mais extremo ao menos', () => {
    const p = [30, 10, 50, 20, 60, 40, 70, 80].map((t, i) => pt(i, t));
    const r = rankExtremes(p);
    expect(ids(r, 'protruding')).toEqual(['w1:1', 'w3:2', 'w0:3']);
    expect(ids(r, 'deep')).toEqual(['w7:1', 'w6:2', 'w4:3']);
  });

  it('com poucos pontos cada lado leva no máximo a metade e nenhum ponto é dos dois', () => {
    expect(rankExtremes([])).toEqual([]);
    expect(rankExtremes([pt(0, 10)])).toEqual([]);
    const two = rankExtremes([pt(0, 10), pt(1, 20)]);
    expect(ids(two, 'protruding')).toEqual(['w0:1']);
    expect(ids(two, 'deep')).toEqual(['w1:1']);
    const five = rankExtremes([10, 20, 30, 40, 50].map((t, i) => pt(i, t)));
    expect(ids(five, 'protruding')).toEqual(['w0:1', 'w1:2']);
    expect(ids(five, 'deep')).toEqual(['w4:1', 'w3:2']);
  });

  it('exatamente 6 pontos: 3 de cada lado', () => {
    const r = rankExtremes([1, 2, 3, 4, 5, 6].map((t, i) => pt(i, t)));
    expect(r).toHaveLength(6);
    expect(new Set(r.map((x) => x.point.arameId)).size).toBe(6);
  });

  it('empate de espessura: menor x vence; espessura negativa vale', () => {
    const r = rankExtremes([pt(2, 10), pt(1, 10), pt(0, -5), pt(3, 99)], 1);
    expect(ids(r, 'protruding')).toEqual(['w0:1']);
    const tie = rankExtremes([pt(2, 10), pt(1, 10), pt(3, 99), pt(4, 99)], 1);
    expect(ids(tie, 'protruding')).toEqual(['w1:1']);
    expect(ids(tie, 'deep')).toEqual(['w4:1']);
  });

  it('n = 0 não destaca nada', () => {
    expect(rankExtremes([pt(0, 1), pt(1, 2)], 0)).toEqual([]);
  });
});

function facade(rows: Array<Array<number | null>>): Facade {
  const arames = [0, 1000].map((x, i) => ({
    id: `w${i}`,
    rotulo: `A${i}`,
    xMm: x,
    travado: false,
  }));
  return {
    id: 'f',
    nome: 'F',
    larguraMm: 1000,
    partidaMm: 150,
    pontosMedicao: legacyPoints(),
    pavimentos: rows.map((_, i) => ({
      id: `p${i}`,
      nome: `P${i}`,
      cotaMm: i * 1000,
      alturaMm: 1000,
    })),
    arames,
    pontos: rows.flatMap((row, i) =>
      row.map((v, j) => ({
        arameId: `w${j}`,
        pavimentoId: `p${i}`,
        base: 'alvenaria' as const,
        medidaMm: v,
        data: null,
        observacao: '',
      })),
    ),
    vaos: [],
    juntasVerticaisMm: [],
    zonasTela: [],
    areas: [],
  };
}

describe('facadeExtremes', () => {
  it('só considera a base pedida e ignora pontos sem medida', () => {
    const f = facade([
      [170, null],
      [190, 160],
    ]);
    f.pontos.push({ ...f.pontos[0]!, base: 'estrutura', medidaMm: 1 });
    const r = facadeExtremes(f, exampleProfile(), 'alvenaria');
    expect(r.map((x) => `${x.kind}:${x.point.arameId}:${x.point.pavimentoId}`)).toEqual([
      'protruding:w1:p1',
      'deep:w0:p1',
    ]);
  });

  it('a altura do ponto de alvenaria é o centro do pavimento sem faixa de estrutura', () => {
    const r = facadeExtremes(facade([[170, 180]]), exampleProfile(), 'alvenaria');
    expect(r[0]!.point.yMm).toBe(500);
  });

  it('com faixa de estrutura a alvenaria sobe e a estrutura fica na faixa', () => {
    const p = exampleProfile();
    p.levantamento = { ...p.levantamento, faixaEstruturaMm: 200 };
    const f = facade([[170, 180]]);
    f.pontos.push({ ...f.pontos[0]!, base: 'estrutura', medidaMm: 175 });
    const alv = facadeExtremes(f, p, 'alvenaria')[0]!.point;
    const est = facadeExtremes(f, p, 'estrutura');
    expect(alv.yMm).toBe(600);
    expect(est).toEqual([]);
  });
});

describe('facadeExtremes sem filtro de ponto', () => {
  it('classifica todos os pontos colhidos juntos; a estrutura legada fica fora', () => {
    const f = facade([[170, 180]]);
    const p = exampleProfile();
    const all = facadeExtremes(f, p, null);
    expect(all).toEqual(facadeExtremes(f, p, 'alvenaria'));
  });
});
