import { describe, expect, it } from 'vitest';
import { interpretDrawing, type Drawing, type DrawingShape, type LayerMap } from './drawing';

const line = (layer: string, x1: number, y1: number, x2: number, y2: number): DrawingShape => ({
  layer,
  closed: false,
  points: [
    { x: x1, y: y1 },
    { x: x2, y: y2 },
  ],
});

/** Retângulo desenhado com quatro LINE soltas, em metros. */
const rectLines = (layer: string, x: number, y: number, w: number, h: number): DrawingShape[] => [
  line(layer, x, y, x + w, y),
  line(layer, x + w, y, x + w, y + h),
  line(layer, x + w, y + h, x, y + h),
  line(layer, x, y + h, x, y),
];

const MAP: LayerMap = { contorno: ['C'], pavimentos: [], vaos: ['V'], juntas: [], tela: [] };
const drawing = (shapes: DrawingShape[]): Drawing => ({
  shapes,
  ignoredEntities: 0,
  approximatedArcs: 0,
  suggestedUnit: null,
});
const run = (shapes: DrawingShape[]) => {
  const r = interpretDrawing(drawing([...rectLines('C', 0, 0, 10, 8), ...shapes]), MAP, {
    unit: 'm',
    originX: null,
    originY: null,
  });
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('vãos desenhados com linhas soltas', () => {
  it('quatro LINE que se tocam viram um vão fechado', () => {
    const r = run(rectLines('V', 2, 2, 1.2, 1.5));
    expect(r.vaos).toHaveLength(1);
    expect(r.report.recusadas).toBe(0);
    const xs = r.vaos[0]!.poligono.map((p) => p.xMm);
    expect(Math.min(...xs)).toBe(2000);
    expect(Math.max(...xs)).toBe(3200);
  });

  it('linhas fora de ordem e invertidas também fecham; dois vãos não se misturam', () => {
    const a = rectLines('V', 2, 2, 1, 1);
    const b = rectLines('V', 5, 2, 1, 1);
    const flipped = [a[2]!, b[1]!, a[0]!, b[3]!, a[3]!, b[0]!, a[1]!, b[2]!].map((s, i) =>
      i % 2 === 0 ? { ...s, points: [...s.points].reverse() } : s,
    );
    expect(run(flipped).vaos).toHaveLength(2);
  });

  it('três linhas (aberto) e junção em T não fecham e são contadas por motivo', () => {
    const open = rectLines('V', 2, 2, 1, 1).slice(0, 3);
    const tee = [
      line('V', 6, 2, 7, 2),
      line('V', 7, 2, 7, 3),
      line('V', 7, 3, 6, 3),
      line('V', 7, 2, 8, 2),
    ];
    const r = run([...open, ...tee]);
    expect(r.vaos).toHaveLength(0);
    // Contam-se trechos depois de juntar o que é inequívoco: 1 (as três linhas) + 3 (o T).
    expect(r.report.recusadasPor.abertas).toBe(4);
    expect(r.warnings.join(' ')).toContain('não fecham contorno');
  });

  it('fora da fachada é contado à parte', () => {
    const r = run(rectLines('V', 9.5, 2, 2, 1));
    expect(r.vaos).toHaveLength(0);
    expect(r.report.recusadasPor).toEqual({ abertas: 0, fora: 1, semArea: 0 });
  });
});
