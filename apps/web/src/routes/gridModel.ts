import type { DecisionPoint, Facade } from '@fassad/core';

export interface GridColumn {
  arameId: string;
  rotulo: string;
  xMm: number;
}

export interface GridRow {
  key: string;
  /** Pavimento e, havendo mais de um ponto de medição, a linha (estrutura, alvenaria...). */
  label: string;
  yMm: number;
  /** Ponto de cada arame (id do arame → ponto); ausente onde não há medida. */
  cells: ReadonlyMap<string, DecisionPoint>;
}

/**
 * Pontos medidos em grade: uma linha por pavimento e ponto de medição (do alto para baixo, como na elevação)
 * e uma coluna por arame (da esquerda para a direita). Só entram arames e linhas que têm ponto.
 */
export function buildGrid(
  facade: Facade,
  points: readonly DecisionPoint[],
): { columns: GridColumn[]; rows: GridRow[] } {
  const wires = new Map<string, GridColumn>();
  const rows = new Map<string, GridRow & { cells: Map<string, DecisionPoint> }>();
  const manyBases = facade.pontosMedicao.length > 1;
  for (const d of points) {
    const p = d.point;
    if (!wires.has(p.arameId)) {
      const rotulo = facade.arames.find((w) => w.id === p.arameId)?.rotulo ?? '';
      wires.set(p.arameId, { arameId: p.arameId, rotulo, xMm: p.xMm });
    }
    const key = `${p.pavimentoId}|${p.base}`;
    let row = rows.get(key);
    if (!row) {
      const floor = facade.pavimentos.find((f) => f.id === p.pavimentoId)?.nome ?? '';
      const base = manyBases ? facade.pontosMedicao.find((m) => m.id === p.base)?.nome : null;
      row = { key, label: [floor, base].filter(Boolean).join(' · '), yMm: p.yMm, cells: new Map() };
      rows.set(key, row);
    }
    row.cells.set(p.arameId, d);
  }
  return {
    columns: [...wires.values()].sort((a, b) => a.xMm - b.xMm),
    rows: [...rows.values()].sort((a, b) => b.yMm - a.yMm),
  };
}

/**
 * Variação da espessura total do ponto em relação à Medição como abre (sem cortes, com o Δ ancorado):
 * `planejada agora − (t sem corte + Δ de partida)`. `tMm` já traz o corte aceito (`t' = t + corte`).
 */
export const variationMm = (
  plannedMm: number,
  tMm: number,
  cutMm: number,
  startDeltaMm: number,
): number => {
  const v = Math.round((plannedMm - (tMm - cutMm + startDeltaMm)) * 10) / 10;
  return v === 0 ? 0 : v;
};
