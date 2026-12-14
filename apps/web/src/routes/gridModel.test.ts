import { describe, expect, it } from 'vitest';
import { decisionPoints, syntheticProject } from '@fassad/core';
import { buildGrid, variationMm } from './gridModel';

const project = syntheticProject({ id: 'proj', now: new Date('2026-01-01T00:00:00Z') });
const facade = project.fachadas.find((f) => f.id === 'f4') ?? project.fachadas[0]!;
const points = decisionPoints(facade, project.perfil, {
  deltaMm: 0,
  critical: null,
  extremesBase: null,
});

describe('buildGrid', () => {
  const { columns, rows } = buildGrid(facade, points);
  it('uma coluna por arame, da esquerda para a direita', () => {
    expect(columns.length).toBe(new Set(points.map((p) => p.point.arameId)).size);
    expect(columns.map((c) => c.xMm)).toEqual([...columns.map((c) => c.xMm)].sort((a, b) => a - b));
  });
  it('linhas do alto para baixo e todos os pontos na grade, sem repetir', () => {
    expect(rows.map((r) => r.yMm)).toEqual([...rows.map((r) => r.yMm)].sort((a, b) => b - a));
    expect(rows.reduce((n, r) => n + r.cells.size, 0)).toBe(points.length);
  });
  it('sem pontos, grade vazia', () => {
    expect(buildGrid(facade, [])).toEqual({ columns: [], rows: [] });
  });
});

describe('variationMm', () => {
  it('sem mudança é zero (e nunca −0)', () => {
    expect(variationMm(30, 20, 0, 10)).toBe(0);
    expect(Object.is(variationMm(30, 20, 0, 10), 0)).toBe(true);
  });
  it('corte no ponto e menor Δ reduzem a espessura; ajuste maior aumenta', () => {
    // t' = 25 (corte 5) e Δ atual 4 (partida 10): 29 − (25 − 5 + 10) = −1
    expect(variationMm(29, 25, 5, 10)).toBe(-1);
    expect(variationMm(33, 20, 0, 10)).toBe(3);
  });
});
