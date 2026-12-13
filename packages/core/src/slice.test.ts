import { describe, expect, it } from 'vitest';
import type { Facade } from './model';
import { exampleProfile } from './profile';
import { evaluateFacade } from './scenario';
import { buildSurface } from './surface';
import { clampSlice, combineMeans, sliceFacade, sliceRange, thicknessStats } from './slice';
import { legacyPoints } from './measurement-points';

/** Fachada de 2 m x 2 m, dois pavimentos de 1 m e dois arames; `ts[i]` é a espessura do pavimento i. */
function facade(ts: number[]): Facade {
  const arames = [
    { id: 'a', rotulo: 'A1', xMm: 0, travado: false },
    { id: 'b', rotulo: 'A2', xMm: 2000, travado: false },
  ];
  return {
    id: 'f',
    nome: 'F',
    larguraMm: 2000,
    partidaMm: 150,
    pontosMedicao: legacyPoints(),
    pavimentos: ts.map((_, i) => ({
      id: `p${i}`,
      nome: `P${i}`,
      cotaMm: i * 1000,
      alturaMm: 1000,
    })),
    arames,
    pontos: ts.flatMap((t, i) =>
      arames.map((w) => ({
        arameId: w.id,
        pavimentoId: `p${i}`,
        base: 'alvenaria' as const,
        medidaMm: t + 150,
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

const profile = () => {
  const p = exampleProfile();
  return {
    ...p,
    calculo: { ...p.calculo, resolucaoMm: 100 },
    levantamento: { ...p.levantamento, faixaEstruturaMm: null },
  };
};

describe('sliceFacade', () => {
  it('desloca todas as medidas e não toca nas áreas', () => {
    const f = facade([30, 40]);
    const s = sliceFacade(f, 5);
    expect(s.pontos.map((p) => p.medidaMm)).toEqual([185, 185, 195, 195]);
    expect(s.areas).toBe(f.areas);
  });

  it('com zero devolve a mesma fachada; mantém medida vazia', () => {
    const f = facade([30]);
    expect(sliceFacade(f, 0)).toBe(f);
    const g = { ...f, pontos: [{ ...f.pontos[0]!, medidaMm: null }] };
    expect(sliceFacade(g, 5).pontos[0]!.medidaMm).toBeNull();
  });

  it('recusa valor que não é número finito', () => {
    expect(() => sliceFacade(facade([30]), Number.NaN)).toThrow(RangeError);
  });

  it('muda a classe nos limites exatos do perfil (20 / 50 / 80 mm do exemplo)', () => {
    const f = facade([19, 19]);
    const at = (d: number) => evaluateFacade(sliceFacade(f, d), null, profile()).q;
    expect(at(0).cutM2).toBeGreaterThan(0);
    expect(at(1).cutM2).toBe(0);
    expect(at(1).singleM2).toBeGreaterThan(0);
    expect(at(31).singleM2).toBeGreaterThan(0); // 50 mm exatos ainda é camada única
    expect(at(31).meshM2).toBe(0);
    expect(at(32).singleM2).toBe(0);
    expect(at(32).meshM2).toBeGreaterThan(0);
    expect(at(61).outM2).toBe(0); // 80 mm exatos ainda cabe
    expect(at(62).outM2).toBeGreaterThan(0);
  });
});

describe('sliceRange e clampSlice', () => {
  it('vai de menos a mais o total máximo do perfil', () => {
    expect(sliceRange(80)).toEqual([-80, 80]);
  });
  it('limita e arredonda ao décimo', () => {
    expect(clampSlice(100, 80)).toBe(80);
    expect(clampSlice(-100, 80)).toBe(-80);
    expect(clampSlice(12.34, 80)).toBe(12.3);
  });
});

describe('thicknessStats', () => {
  it('é a média ponderada pela área, por fachada e por pavimento', () => {
    const s = buildSurface(facade([20, 40]), profile());
    const st = thicknessStats(s);
    expect(st.meanMm).toBeCloseTo(30, 0);
    expect(st.areaM2).toBe(4);
    expect(st.floors.map((x) => x.name)).toEqual(['P0', 'P1']);
    expect(st.floors[0]!.meanMm!).toBeLessThan(st.floors[1]!.meanMm!);
  });

  it('o ajuste soma à média', () => {
    const base = thicknessStats(buildSurface(facade([30, 30]), profile())).meanMm!;
    const up = thicknessStats(buildSurface(sliceFacade(facade([30, 30]), 7), profile())).meanMm!;
    expect(up - base).toBeCloseTo(7, 5);
  });

  it('sem dado devolve média nula', () => {
    const f = { ...facade([30]), pontos: [] };
    expect(thicknessStats(buildSurface(f, profile())).meanMm).toBeNull();
  });
});

describe('combineMeans', () => {
  it('pondera pela área e ignora fachada sem média', () => {
    const m = combineMeans([
      { areaM2: 10, meanMm: 20 },
      { areaM2: 30, meanMm: 40 },
      { areaM2: 5, meanMm: null },
    ]);
    expect(m).toEqual({ areaM2: 40, meanMm: 35 });
    expect(combineMeans([]).meanMm).toBeNull();
  });
});
