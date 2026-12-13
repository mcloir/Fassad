import { describe, expect, it } from 'vitest';
import { interpretDrawing } from './drawing';
import {
  groupSurfaces,
  weldVertices,
  SURFACE_LIMITS,
  SURFACE_TOLERANCES,
  type TriMesh,
} from './surfaces';
import {
  PROJECTED_LAYER_MAP,
  addFloorLines,
  projectSurfaces,
  PROJECTION_LIMITS,
  type ProjectionInput,
} from './surface-projection';

/** Quadrilátero no plano y = `y` (fachada voltada para -y), de x0..x1 e z0..z1, em 2 triângulos. */
function wall(x0: number, x1: number, z0: number, z1: number, y = 0) {
  return {
    v: [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1],
    t: [0, 1, 2, 0, 2, 3],
  };
}
function mesh(...parts: Array<{ v: number[]; t: number[] }>): TriMesh {
  const vertices: number[] = [];
  const triangles: number[] = [];
  for (const p of parts) {
    const base = vertices.length / 3;
    vertices.push(...p.v);
    triangles.push(...p.t.map((i) => i + base));
  }
  return { vertices: Float64Array.from(vertices), triangles: Uint32Array.from(triangles) };
}
const groups = (m: TriMesh) => {
  const r = groupSurfaces(m);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe('groupSurfaces', () => {
  it('um quadrilátero é uma superfície; área e caixa em mm', () => {
    const g = groups(mesh(wall(0, 10_000, 0, 3000)));
    expect(g.surfaces).toHaveLength(1);
    expect(g.surfaces[0]!.areaMm2).toBeCloseTo(30_000_000);
    expect(g.surfaces[0]!.max).toEqual([10_000, 0, 3000]);
    expect(Math.abs(g.surfaces[0]!.normal[1])).toBeCloseTo(1);
  });

  it('planos paralelos afastados viram superfícies separadas, da maior para a menor', () => {
    const g = groups(mesh(wall(0, 1000, 0, 1000, 0), wall(0, 5000, 0, 3000, 300)));
    expect(g.surfaces.map((s) => s.id)).toEqual([0, 1]);
    expect(g.surfaces[0]!.areaMm2).toBeGreaterThan(g.surfaces[1]!.areaMm2);
  });

  it('vizinhos coplanares viram uma; vértices duplicados são soldados', () => {
    const g = groups(mesh(wall(0, 1000, 0, 1000), wall(1000, 2000, 0, 1000)));
    expect(g.surfaces).toHaveLength(1);
  });

  it('limite do ângulo entre triângulos vizinhos (1°)', () => {
    // Dobra em torno do eixo z: dois triângulos que dividem a aresta vertical x = y = 0.
    const hinge = (deg: number) => {
      const r = (deg * Math.PI) / 180;
      return {
        v: [0, 0, 0, 0, 0, 1000, 1000, 0, 0, -1000 * Math.cos(r), 1000 * Math.sin(r), 0],
        t: [0, 1, 2, 0, 1, 3],
      };
    };
    expect(groups(mesh(hinge(SURFACE_TOLERANCES.angleDeg - 0.1))).surfaces).toHaveLength(1);
    expect(groups(mesh(hinge(SURFACE_TOLERANCES.angleDeg + 0.1))).surfaces).toHaveLength(2);
  });

  it('triângulo de área zero e vértice repetido são descartados e contados', () => {
    const m = mesh(wall(0, 1000, 0, 1000), {
      v: [0, 0, 0, 1, 0, 0, 2, 0, 0, 5, 5, 5],
      t: [0, 1, 2, 3, 3, 3],
    });
    expect(groups(m).degenerate).toBe(2);
  });

  it('malha inválida: NaN, índice fora, formato, acima do teto', () => {
    const bad = (m: TriMesh) => expect(groupSurfaces(m).ok).toBe(false);
    bad({ vertices: [NaN, 0, 0, 1, 0, 0, 1, 0, 1], triangles: [0, 1, 2] });
    bad({ vertices: [0, 0, 0, 1, 0, 0, 1, 0, 1], triangles: [0, 1, 3] });
    bad({ vertices: [0, 0, 0, 1, 0, 0, 1, 0, 1], triangles: [0, 1] });
    bad({ vertices: [2e6, 0, 0, 1, 0, 0, 1, 0, 1], triangles: [0, 1, 2] });
    bad({
      vertices: [0, 0, 0],
      triangles: { length: (SURFACE_LIMITS.maxTriangles + 1) * 3 } as never,
    });
  });

  it('teto de superfícies: as menores saem e são contadas', () => {
    const parts = Array.from({ length: SURFACE_LIMITS.maxSurfaces + 3 }, (_, i) =>
      wall(0, 100, 0, 100, i * 100),
    );
    const g = groups(mesh(...parts));
    expect(g.surfaces).toHaveLength(SURFACE_LIMITS.maxSurfaces);
    expect(g.omitted).toBe(3);
  });
});

describe('projectSurfaces', () => {
  const opts = { unit: 'mm' as const, originX: null, originY: null };
  const setup = () => {
    // Fachada 10 m x 9 m com um vão de 1 m x 1,2 m (parede e vão em planos paralelos).
    const m = mesh(wall(0, 10_000, 0, 9000), wall(2000, 3000, 1000, 2200, -50));
    return { m, set: groups(m) };
  };
  const ids = (set: ReturnType<typeof groups>) => ({
    big: set.surfaces[0]!.id,
    small: set.surfaces[1]!.id,
  });

  it('gera o mesmo layout que um desenho de elevação: largura, altura, pavimentos e vão', () => {
    const { m, set } = setup();
    const { big, small } = ids(set);
    const r = projectSurfaces(m, set, {
      contorno: [big],
      vaos: [small],
      pisosMm: [3000, 6000],
      invert: false,
    });
    if (!r.ok) throw new Error(r.error);
    const layout = interpretDrawing(r.value.drawing, PROJECTED_LAYER_MAP, opts);
    expect(layout.ok).toBe(true);
    if (!layout.ok) return;
    expect(layout.larguraMm).toBe(10_000);
    expect(layout.pavimentos.map((p: { alturaMm: number }) => p.alturaMm)).toEqual([
      3000, 3000, 3000,
    ]);
    expect(layout.vaos).toHaveLength(1);
    expect(r.value.report.depthSpreadMm).toBe(0);
    expect(r.value.report.vaosApproximated).toBe(0);
    expect(r.value.drawing.shapes.find((x) => x.layer === 'vaos')!.points).toHaveLength(4);
  });

  it('invert espelha x', () => {
    const { m, set } = setup();
    const { big, small } = ids(set);
    const a = projectSurfaces(m, set, {
      contorno: [big],
      vaos: [small],
      pisosMm: [],
      invert: false,
    });
    const b = projectSurfaces(m, set, {
      contorno: [big],
      vaos: [small],
      pisosMm: [],
      invert: true,
    });
    if (!a.ok || !b.ok) throw new Error('falhou');
    const xa = a.value.drawing.shapes
      .at(-1)!
      .points.map((p) => p.x)
      .sort((p, q) => p - q);
    const xb = b.value.drawing.shapes
      .at(-1)!
      .points.map((p) => -p.x)
      .sort((p, q) => p - q);
    expect(xb).toEqual(xa);
  });

  it('saque: contornos em profundidades diferentes entram e a diferença é informada', () => {
    const m = mesh(wall(0, 5000, 0, 3000, 0), wall(5000, 9000, 0, 3000, 300));
    const set = groups(m);
    const r = projectSurfaces(m, set, { contorno: [0, 1], vaos: [], pisosMm: [], invert: false });
    if (!r.ok) throw new Error(r.error);
    expect(r.value.report.depthSpreadMm).toBeCloseTo(300);
  });

  it('recusa: sem contorno, id inexistente, piso inválido, piso demais', () => {
    const { m, set } = setup();
    const base: ProjectionInput = { contorno: [0], vaos: [], pisosMm: [], invert: false };
    const no = (i: Partial<ProjectionInput>) =>
      expect(projectSurfaces(m, set, { ...base, ...i }).ok).toBe(false);
    no({ contorno: [] });
    no({ contorno: [99] });
    no({ vaos: [99] });
    no({ pisosMm: [NaN] });
    no({ pisosMm: [2e6] });
    no({ pisosMm: Array.from({ length: PROJECTION_LIMITS.maxFloorLines + 1 }, (_, i) => i) });
  });

  it('recusa laje (normal vertical) e superfícies perpendiculares', () => {
    const slab = { v: [0, 0, 0, 1000, 0, 0, 1000, 1000, 0, 0, 1000, 0], t: [0, 1, 2, 0, 2, 3] };
    const side = { v: [0, 0, 0, 0, 1000, 0, 0, 1000, 1000, 0, 0, 1000], t: [0, 1, 2, 0, 2, 3] };
    const a = mesh(slab);
    expect(
      projectSurfaces(a, groups(a), { contorno: [0], vaos: [], pisosMm: [], invert: false }).ok,
    ).toBe(false);
    const b = mesh(wall(0, 3000, 0, 3000), side);
    expect(
      projectSurfaces(b, groups(b), { contorno: [0, 1], vaos: [], pisosMm: [], invert: false }).ok,
    ).toBe(false);
  });

  it('vão não paralelo é descartado e contado', () => {
    const m = mesh(wall(0, 5000, 0, 3000), {
      v: [0, 0, 0, 0, 1000, 0, 0, 1000, 1000, 0, 0, 1000],
      t: [0, 1, 2, 0, 2, 3],
    });
    const set = groups(m);
    const r = projectSurfaces(m, set, { contorno: [0], vaos: [1], pisosMm: [], invert: false });
    if (!r.ok) throw new Error(r.error);
    expect(r.value.report.vaosRefused).toBe(1);
    expect(r.value.report.vaos).toBe(0);
  });

  it('nomes e ids do arquivo nunca chegam ao desenho: só camadas fixas', () => {
    const { m, set } = setup();
    const r = projectSurfaces(m, set, { contorno: [0], vaos: [1], pisosMm: [3000], invert: false });
    if (!r.ok) throw new Error(r.error);
    const layers = new Set(r.value.drawing.shapes.map((s) => s.layer));
    expect([...layers].sort()).toEqual(['contorno', 'pavimentos', 'vaos']);
  });

  it('vão com furo (dois laços) vira o retângulo envolvente e é contado', () => {
    const o = [0, 4000, 4000, 0];
    const i = [1000, 3000, 3000, 1000];
    const v: number[] = [];
    for (const [xs, zs] of [
      [o, o.map((_, k) => [0, 0, 4000, 4000][k]!)],
      [i, i.map((_, k) => [1000, 1000, 3000, 3000][k]!)],
    ] as const) {
      xs.forEach((x, k) => v.push(x, -50, zs[k]!));
    }
    const ring = { v, t: [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] };
    const m = mesh(wall(0, 10_000, 0, 9000), ring);
    const set = groups(m);
    const r = projectSurfaces(m, set, { contorno: [0], vaos: [1], pisosMm: [], invert: false });
    if (!r.ok) throw new Error(r.error);
    expect(r.value.report.vaosApproximated).toBe(1);
    expect(r.value.drawing.shapes.find((x) => x.layer === 'vaos')!.points).toHaveLength(4);
  });

  it('superfície enorme (centenas de milhares de triângulos) projeta sem estourar a pilha', () => {
    const n = 360; // grade n x n de quadrados = 2·n² triângulos (259.200)
    const vertices: number[] = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) vertices.push(i * 10, 0, j * 10);
    const triangles: number[] = [];
    const at = (i: number, j: number) => j * (n + 1) + i;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        triangles.push(
          at(i, j),
          at(i + 1, j),
          at(i + 1, j + 1),
          at(i, j),
          at(i + 1, j + 1),
          at(i, j + 1),
        );
      }
    }
    const m: TriMesh = {
      vertices: Float64Array.from(vertices),
      triangles: Uint32Array.from(triangles),
    };
    const set = groups(m);
    expect(set.surfaces).toHaveLength(1);
    const r = projectSurfaces(m, set, { contorno: [0], vaos: [], pisosMm: [], invert: false });
    expect(r.ok ? 'ok' : r.error).toBe('ok');
  }, 30_000);

  it('addFloorLines troca as cotas sem refazer a geometria e valida', () => {
    const { m, set } = setup();
    const r = projectSurfaces(m, set, { contorno: [0], vaos: [], pisosMm: [], invert: false });
    if (!r.ok) throw new Error(r.error);
    const base = r.value.drawing;
    const a = addFloorLines(base, [3000, 6000]);
    if (!a.ok) throw new Error(a.error);
    const floors = (d: typeof base) => d.shapes.filter((s) => s.layer === 'pavimentos');
    expect(floors(a.value)).toHaveLength(2);
    expect(floors(a.value)[0]!.points.map((p) => p.x)).toEqual([0, 10_000]);
    const b = addFloorLines(a.value, [1000]);
    if (!b.ok) throw new Error(b.error);
    expect(floors(b.value)).toHaveLength(1);
    expect(floors(base)).toHaveLength(0);
    expect(addFloorLines(base, [NaN]).ok).toBe(false);
    expect(addFloorLines(base, [2e6]).ok).toBe(false);
    expect(
      addFloorLines(
        base,
        Array.from({ length: PROJECTION_LIMITS.maxFloorLines + 1 }, () => 1),
      ).ok,
    ).toBe(false);
  });

  it('a soldagem passada de fora dá o mesmo resultado', () => {
    const { m, set } = setup();
    const input = { contorno: [0], vaos: [1], pisosMm: [3000], invert: false };
    const a = projectSurfaces(m, set, input);
    const b = projectSurfaces(m, set, input, weldVertices(m));
    expect(b).toEqual(a);
  });
});
