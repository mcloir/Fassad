import { describe, expect, it } from 'vitest';
import {
  exportTableName,
  pointsByFacade,
  pointsTable,
  POINTS_HEADER,
  quantitiesTable,
  QUANTITIES_HEADER,
} from './export';
import { DXF_LAYERS, facadeDrawing } from './export-dxf';
import { buildSurface } from './surface';
import { facadeQuantities, sumBuckets } from './quantities';
import { meshQuantity, sumMesh } from './mesh';
import { syntheticProject } from './samples/synthetic';

const project = () => syntheticProject({ id: 'p1', now: new Date('2026-11-22T12:00:00Z') });

describe('tabela de pontos', () => {
  it('uma linha por ponto medido, com cabeçalho e ordem estável', () => {
    const p = project();
    const t = pointsTable(p);
    expect(t[0]).toEqual([...POINTS_HEADER]);
    const measured = p.fachadas.reduce(
      (n, f) => n + f.pontos.filter((x) => x.medidaMm !== null).length,
      0,
    );
    expect(t.length - 1).toBe(measured);
    expect(pointsTable(p)).toEqual(t);
  });

  it('ponto sem medida, de arame ou pavimento removido não sai', () => {
    const p = project();
    const f = p.fachadas[0]!;
    const q = {
      fachadas: [
        {
          ...f,
          pontos: [
            ...f.pontos.slice(0, 1).map((x) => ({ ...x, medidaMm: null })),
            { ...f.pontos[1]!, arameId: 'sumiu' },
          ],
        },
      ],
    };
    expect(pointsTable(q)).toHaveLength(1);
  });

  it('texto livre fica como texto (a neutralização é do escritor de planilha)', () => {
    const p = project();
    const f = p.fachadas[0]!;
    const q = { fachadas: [{ ...f, pontos: [{ ...f.pontos[0]!, observacao: '=1+1' }] }] };
    expect(pointsTable(q)[1]![7]).toBe('=1+1');
  });
});

describe('tabela de quantitativos', () => {
  it('uma linha por fachada mais o total; o total é a soma das linhas', () => {
    const p = project();
    const surfaces = p.fachadas.map((f) => buildSurface(f, p.perfil));
    const list = p.fachadas.map((f, i) => facadeQuantities(f, surfaces[i]!));
    const meshes = new Map(
      p.fachadas.map((f, i) => [f.id, meshQuantity(f, surfaces[i]!, p.perfil)] as const),
    );
    const total = { bucket: sumBuckets(list), mesh: sumMesh([...meshes.values()], p.perfil) };
    const t = quantitiesTable(p.fachadas, list, meshes, total);
    expect(t[0]).toEqual([...QUANTITIES_HEADER]);
    expect(t).toHaveLength(p.fachadas.length + 2);
    expect(t.at(-1)![0]).toBe('Total');
    const sum = t.slice(1, -1).reduce((a, row) => a + (row[1] as number), 0);
    expect(Math.abs(sum - (t.at(-1)![1] as number))).toBeLessThan(0.02);
  });
});

describe('desenho para DXF', () => {
  it('camadas nomeadas: arames da base ao topo, um caminho por pavimento, áreas por tipo', () => {
    const f = project().fachadas[0]!;
    const withArea = {
      ...f,
      areas: [
        {
          id: 'a',
          nome: 'x',
          tipo: 'tela' as const,
          origem: 'manual' as const,
          travado: false,
          poligono: [
            { xMm: 0, yMm: 0 },
            { xMm: 10, yMm: 0 },
            { xMm: 10, yMm: 10 },
          ],
        },
      ],
    };
    const d = facadeDrawing(withArea);
    const by = (l: string) => d.filter((x) => x.layer === l);
    expect(by(DXF_LAYERS.arames)).toHaveLength(f.arames.length);
    expect(by(DXF_LAYERS.pavimentos)).toHaveLength(f.pavimentos.length);
    expect(by(DXF_LAYERS.tela)).toHaveLength(1);
    expect(by(DXF_LAYERS.contorno)).toHaveLength(1);
    const top = Math.max(...f.pavimentos.map((x) => x.cotaMm + x.alturaMm));
    expect(by(DXF_LAYERS.arames)[0]!.points.map((p) => p.y)).toEqual([0, top]);
  });
});

describe('pontos por fachada', () => {
  it('fachadas com o mesmo nome não misturam pontos', () => {
    const p = project();
    const [a, b] = p.fachadas;
    const twin = { fachadas: [a!, { ...b!, nome: a!.nome }] };
    const m = pointsByFacade(twin);
    expect(m.get(a!.id)).toHaveLength(a!.pontos.filter((x) => x.medidaMm !== null).length);
    expect(m.get(b!.id)).toHaveLength(b!.pontos.filter((x) => x.medidaMm !== null).length);
    expect(pointsTable(twin).length - 1).toBe([...m.values()].reduce((n, r) => n + r.length, 0));
  });
});

describe('nome de arquivo', () => {
  it('neutro: só tipo e data', () => {
    expect(exportTableName('pontos', 'csv', new Date('2026-11-22T12:00:00Z'))).toBe(
      'fassad-pontos-2026-11-22.csv',
    );
  });
});
