import { describe, expect, it } from 'vitest';
import type { Drawing, DrawingShape } from './drawing';
import { drawingBounds, drawingInRegion, suggestRegions } from './drawing-regions';

/** Retângulo cheio de linhas horizontais e verticais (uma "fachada" sintética). */
function block(x0: number, y0: number, w: number, h: number, lines = 12): DrawingShape[] {
  const out: DrawingShape[] = [
    {
      layer: 'CONTORNO',
      closed: true,
      points: [
        { x: x0, y: y0 },
        { x: x0 + w, y: y0 },
        { x: x0 + w, y: y0 + h },
        { x: x0, y: y0 + h },
      ],
    },
  ];
  for (let i = 1; i <= lines; i++) {
    const y = y0 + (h * i) / (lines + 1);
    out.push({
      layer: 'PISO',
      closed: false,
      points: [
        { x: x0, y },
        { x: x0 + w, y },
      ],
    });
  }
  return out;
}

const drawing = (shapes: DrawingShape[]): Drawing => ({
  shapes,
  ignoredEntities: 0,
  approximatedArcs: 0,
  suggestedUnit: null,
});

describe('regiões do desenho', () => {
  it('três fachadas separadas por vazio viram três regiões, da maior para a menor', () => {
    const d = drawing([
      ...block(0, 0, 40, 30, 14),
      ...block(60, 0, 40, 20, 10),
      ...block(0, 50, 100, 10, 8),
    ]);
    const r = suggestRegions(d);
    expect(r).toHaveLength(3);
    expect(r.map((x) => x.count)).toEqual([15, 11, 9]);
    const first = r[0]!;
    expect([first.xMin, first.yMin, first.xMax, first.yMax]).toEqual([0, 0, 40, 30]);
  });

  it('uma fachada só devolve uma região com o contorno inteiro', () => {
    const r = suggestRegions(drawing(block(5, 7, 30, 20)));
    expect(r).toHaveLength(1);
    expect([r[0]!.xMin, r[0]!.yMax]).toEqual([5, 27]);
  });

  it('blocos pequenos (carimbo, legenda) não são sugeridos, mas não somem do desenho', () => {
    const stamp: DrawingShape[] = [
      {
        layer: 'T',
        closed: false,
        points: [
          { x: 90, y: 90 },
          { x: 95, y: 90 },
        ],
      },
    ];
    const d = drawing([...block(0, 0, 40, 30), ...stamp]);
    expect(suggestRegions(d)).toHaveLength(1);
    expect(d.shapes).toHaveLength(14);
  });

  it('desenho vazio ou sem extensão não gera região', () => {
    expect(suggestRegions(drawing([]))).toEqual([]);
    const ponto: DrawingShape = { layer: 'A', closed: false, points: [{ x: 1, y: 1 }] };
    expect(suggestRegions(drawing([ponto]))).toEqual([]);
    expect(drawingBounds([])).toBeNull();
  });

  it('filtrar pela região fica só com as formas dela, sem alterar o original', () => {
    const d = drawing([...block(0, 0, 40, 30), ...block(60, 0, 40, 20)]);
    const [a] = suggestRegions(d);
    const only = drawingInRegion(d, a!);
    expect(only.shapes).toHaveLength(a!.count);
    expect(only.shapes.every((s) => s.points.every((p) => p.x <= 40))).toBe(true);
    expect(d.shapes).toHaveLength(26);
  });

  it('o limite de separação muda o agrupamento', () => {
    const d = drawing([...block(0, 0, 40, 30), ...block(45, 0, 40, 30)]);
    expect(suggestRegions(d, { gapFraction: 0.01 })).toHaveLength(2);
    expect(suggestRegions(d, { gapFraction: 0.2 })).toHaveLength(1);
  });
});
