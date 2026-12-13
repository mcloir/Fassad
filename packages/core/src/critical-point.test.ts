import { describe, expect, it } from 'vitest';
import {
  candidateThickness,
  checkCritical,
  criticalDelta,
  findProminentPoint,
  nearestMeasuredPoint,
  type CriticalInput,
} from './critical-point';
import type { Facade } from './model';
import { exampleProfile } from './profile';
import { legacyPoints } from './measurement-points';

const base: CriticalInput = { tPointMm: 12, cutMm: 5, eMinMm: 20, maxTotalMm: 80 };

describe('criticalDelta', () => {
  it('Δ = e_min − t_p − c', () => {
    expect(criticalDelta(base)).toEqual({ ok: true, deltaMm: 3 });
    expect(criticalDelta({ ...base, cutMm: 0 })).toEqual({ ok: true, deltaMm: 8 });
  });

  it('t_p = e_min sem corte dá 0, nunca -0', () => {
    const r = criticalDelta({ ...base, tPointMm: 20, cutMm: 0 });
    expect(r.ok && Object.is(r.deltaMm, 0)).toBe(true);
    const s = criticalDelta({ ...base, tPointMm: 15, cutMm: 5 });
    expect(s.ok && Object.is(s.deltaMm, 0)).toBe(true);
  });

  it('t_p maior que e_min dá Δ negativo', () => {
    expect(criticalDelta({ ...base, tPointMm: 30, cutMm: 0 })).toEqual({ ok: true, deltaMm: -10 });
  });

  it('espessura negativa no ponto entra na conta', () => {
    expect(criticalDelta({ ...base, tPointMm: -4, cutMm: 0 })).toEqual({ ok: true, deltaMm: 24 });
  });

  it('absorve ruído de ponto flutuante (0,1 mm)', () => {
    expect(criticalDelta({ ...base, tPointMm: 12.3, cutMm: 4.1 })).toEqual({
      ok: true,
      deltaMm: 3.6,
    });
  });

  it('o ajuste do pavimento reduz o Δ da fachada', () => {
    expect(criticalDelta({ ...base, floorAdjustMm: 2 })).toEqual({ ok: true, deltaMm: 1 });
  });

  it('limite do intervalo: |Δ| igual ao total é aceito; 0,1 acima é recusado', () => {
    expect(criticalDelta({ ...base, tPointMm: -60, cutMm: 0 })).toEqual({ ok: true, deltaMm: 80 });
    expect(criticalDelta({ ...base, tPointMm: -60.1, cutMm: 0 }).ok).toBe(false);
    expect(criticalDelta({ ...base, tPointMm: 100, cutMm: 0 })).toEqual({ ok: true, deltaMm: -80 });
    expect(criticalDelta({ ...base, tPointMm: 100.1, cutMm: 0 }).ok).toBe(false);
  });

  it('recusa entradas inválidas', () => {
    for (const bad of [
      { cutMm: -0.1 },
      { cutMm: Number.NaN },
      { tPointMm: Number.POSITIVE_INFINITY },
      { eMinMm: 0 },
      { eMinMm: -1 },
      { eMinMm: 80.1 },
      { eMinMm: Number.NaN },
      { floorAdjustMm: Number.NaN },
      { maxTotalMm: Number.NaN },
    ])
      expect(criticalDelta({ ...base, ...bad }).ok).toBe(false);
  });

  it('e_min igual ao total máximo é aceito', () => {
    expect(criticalDelta({ ...base, eMinMm: 80, tPointMm: 80, cutMm: 0 }).ok).toBe(true);
  });
});

describe('checkCritical', () => {
  it('com e_min = mínimo da camada o corte quantificado é o decidido', () => {
    const c = checkCritical(base, 20);
    expect(c).toEqual({ quantifiedCutMm: 5, belowProfileMin: false, diverges: false });
    expect(checkCritical({ ...base, cutMm: 0 }, 20).diverges).toBe(false);
  });

  it('e_min acima do mínimo do perfil: diverge e mostra o quantificado', () => {
    const c = checkCritical({ ...base, eMinMm: 25, cutMm: 10 }, 20);
    expect(c.quantifiedCutMm).toBe(5);
    expect(c.diverges).toBe(true);
  });

  it('e_min abaixo do mínimo do perfil é sinalizado', () => {
    const c = checkCritical({ ...base, eMinMm: 15, cutMm: 0 }, 20);
    expect(c.belowProfileMin).toBe(true);
    expect(c.quantifiedCutMm).toBe(5);
  });

  it('e_min exatamente no mínimo não é "abaixo"', () => {
    expect(checkCritical(base, 20).belowProfileMin).toBe(false);
  });
});

/** Fachada de 3 arames e 2 pavimentos de 1 m; `m[floor][wire]` (null = sem medida), d₀ = 150. */
function facade(m: Array<Array<number | null>>, partidaMm: number | null = 150): Facade {
  const arames = [0, 1000, 2000].map((x, i) => ({
    id: `w${i}`,
    rotulo: `A${i}`,
    xMm: x,
    travado: false,
  }));
  return {
    id: 'f',
    nome: 'F',
    larguraMm: 2000,
    partidaMm,
    pontosMedicao: legacyPoints(),
    pavimentos: m.map((_, i) => ({ id: `p${i}`, nome: `P${i}`, cotaMm: i * 1000, alturaMm: 1000 })),
    arames,
    pontos: m.flatMap((row, i) =>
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

const profile = exampleProfile();

describe('findProminentPoint', () => {
  it('escolhe o menor t (t = m − d₀)', () => {
    const p = findProminentPoint(
      facade([
        [180, 175, 190],
        [200, 140, 170],
      ]),
      profile,
    );
    expect(p).toMatchObject({
      arameId: 'w1',
      pavimentoId: 'p1',
      tMm: -10,
      xMm: 1000,
      cotaMm: 1000,
    });
  });

  it('t negativo é candidato e medida vazia é ignorada', () => {
    const p = findProminentPoint(facade([[null, 100, 160]]), profile);
    expect(p?.tMm).toBe(-50);
    expect(findProminentPoint(facade([[null, null, null]]), profile)).toBeNull();
    expect(findProminentPoint({ ...facade([[170]]), pontos: [] }, profile)).toBeNull();
  });

  it('empate: menor x e depois menor cota', () => {
    const f = facade([
      [170, 170, 170],
      [170, 170, 170],
    ]);
    expect(findProminentPoint(f, profile)).toMatchObject({ xMm: 0, cotaMm: 0 });
    const g = facade([
      [190, 190, 190],
      [170, 170, 190],
    ]);
    expect(findProminentPoint(g, profile)).toMatchObject({ xMm: 0, cotaMm: 1000 });
  });

  it('ponto único', () => {
    const f = facade([[null, 165, null]]);
    expect(findProminentPoint(f, profile)).toMatchObject({ arameId: 'w1', tMm: 15 });
  });

  it('usa o valor de partida da fachada, senão o do perfil', () => {
    expect(findProminentPoint(facade([[200]], 100), profile)?.tMm).toBe(100);
    expect(findProminentPoint(facade([[200]], null), profile)?.tMm).toBe(
      200 - profile.partida.padraoMm,
    );
  });

  it('ignora ponto de arame ou pavimento que não existe', () => {
    const f = facade([[170, 175, 180]]);
    f.pontos.push({ ...f.pontos[0]!, arameId: 'fantasma', medidaMm: 0 });
    expect(findProminentPoint(f, profile)?.tMm).toBe(20);
  });
});

describe('nearestMeasuredPoint', () => {
  const f = facade([
    [170, 175, 180],
    [190, 160, null],
  ]);

  it('encaixa no ponto medido mais próximo do clique', () => {
    expect(nearestMeasuredPoint(f, profile, 900, 1500)).toMatchObject({
      arameId: 'w1',
      pavimentoId: 'p1',
    });
    expect(nearestMeasuredPoint(f, profile, 100, 400)).toMatchObject({
      arameId: 'w0',
      pavimentoId: 'p0',
    });
  });

  it('célula sem medida cai no vizinho medido', () => {
    expect(nearestMeasuredPoint(f, profile, 2000, 1400)).toMatchObject({
      arameId: 'w2',
      pavimentoId: 'p0',
    });
  });

  it('clique fora da fachada vai ao mais próximo; coordenada inválida e sem medida dão null', () => {
    expect(nearestMeasuredPoint(f, profile, -5000, -5000)).toMatchObject({
      arameId: 'w0',
      pavimentoId: 'p0',
    });
    expect(nearestMeasuredPoint(f, profile, Number.NaN, 0)).toBeNull();
    expect(nearestMeasuredPoint(facade([[null]]), profile, 0, 0)).toBeNull();
  });

  it('empate de distância: menor t', () => {
    // clique equidistante entre w0 e w1 (x = 500) no pavimento 0: t de w0 = 20, w1 = 25
    expect(nearestMeasuredPoint(f, profile, 500, 500)?.arameId).toBe('w0');
  });
});

describe('candidateThickness', () => {
  it('é m − d₀', () => expect(candidateThickness(170, 150)).toBe(20));
});
