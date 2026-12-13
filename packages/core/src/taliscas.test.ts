import { describe, expect, it } from 'vitest';
import type { Facade } from './model';
import { taliscaCount } from './taliscas';

const profile = { referencias: { taliscaHMm: 2000, taliscaVMm: 2000 } };
const facade = (xs: number[], top: number): Facade =>
  ({
    id: 'f',
    nome: 'F',
    larguraMm: 20000,
    partidaMm: null,
    pavimentos: [{ id: 'p', nome: 'P', cotaMm: 0, alturaMm: top }],
    arames: xs.map((x, i) => ({ id: `w${i}`, rotulo: `A${i}`, xMm: x, travado: false })),
    pontos: [],
    vaos: [],
    juntasVerticaisMm: [],
    zonasTela: [],
    areas: [],
  }) as unknown as Facade;

describe('taliscas pela regra de distância máxima', () => {
  it('distância exatamente no máximo não pede coluna extra; um milímetro acima pede', () => {
    expect(taliscaCount(facade([0, 2000, 4000], 2000), profile).extraColumns).toBe(0);
    expect(taliscaCount(facade([0, 2001], 2000), profile).extraColumns).toBe(1);
    expect(taliscaCount(facade([0, 4000], 2000), profile).extraColumns).toBe(1);
    expect(taliscaCount(facade([0, 4001], 2000), profile).extraColumns).toBe(2);
  });

  it('dois arames a exatamente o máximo: sem extra; a 2000,001 mm: uma coluna extra', () => {
    expect(taliscaCount(facade([0, 2000], 2000), profile).extraColumns).toBe(0);
    expect(taliscaCount(facade([0, 2000.001], 2000), profile).extraColumns).toBe(1);
  });

  it('altura: base mais uma a cada máximo vertical (limite exato e 1 mm acima)', () => {
    expect(taliscaCount(facade([0], 2000), profile).perColumn).toBe(2);
    expect(taliscaCount(facade([0], 2001), profile).perColumn).toBe(3);
    expect(taliscaCount(facade([0], 6000), profile).perColumn).toBe(4);
  });

  it('total = colunas × taliscas por coluna', () => {
    const c = taliscaCount(facade([0, 3000, 6000], 5000), profile);
    expect(c).toEqual({ columns: 5, extraColumns: 2, perColumn: 4, total: 20 });
  });

  it('sem arames ou sem altura: zero; o passo vem do perfil, não do código', () => {
    expect(taliscaCount(facade([], 5000), profile).total).toBe(0);
    expect(taliscaCount(facade([0, 1000], 0), profile).total).toBe(0);
    const tight = { referencias: { taliscaHMm: 500, taliscaVMm: 1000 } };
    expect(taliscaCount(facade([0, 1000], 1000), tight)).toMatchObject({
      extraColumns: 1,
      perColumn: 2,
      total: 6,
    });
  });
});
