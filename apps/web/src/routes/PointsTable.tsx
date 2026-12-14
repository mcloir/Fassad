import { useMemo } from 'react';
import type { DecisionPoint, Facade } from '@fassad/core';
import { Card, CardTitle } from '../ui/kit';
import { TREND_COLORS } from '../ui/fixed-colors';
import { formatSignedMm } from '../ui/format';
import { trendOf } from '../ui/trend';
import type { MapPoint } from './MapCanvas';
import { MinThicknessField } from './DecisionPanels';
import { valueText } from './MapMarkers';
import { buildGrid, variationMm } from './gridModel';
import type { Decision } from './useDecision';

const GLYPH = { critical: '◆ ', protrusion: '▲ ', recess: '▼ ', none: '' } as const;

function glyphOf(r: DecisionPoint): string {
  if (r.critical) return GLYPH.critical;
  if (r.extreme === null) return GLYPH.none;
  return r.extreme.kind === 'protruding' ? GLYPH.protrusion : GLYPH.recess;
}

/** Uma célula: espessura total do ponto e, abaixo, a variação em relação à Medição como abre. */
function Cell({
  r,
  d,
  selected,
  onSelect,
}: {
  r: DecisionPoint;
  d: Decision;
  selected: boolean;
  onSelect: (p: MapPoint) => void;
}) {
  const v = variationMm(r.plannedMm, r.point.tMm, d.cutOf(r.key), d.startDelta);
  const t = trendOf('lower', 0, v, 1);
  return (
    <button
      type="button"
      onClick={() => onSelect({ xMm: r.point.xMm, yMm: r.point.yMm })}
      aria-pressed={selected}
      className={`flex min-h-control w-full flex-col items-end justify-center rounded-md px-2 py-0.5 tabular-nums hover:bg-raised ${
        selected ? 'bg-accent/10 ring-2 ring-accent' : ''
      } ${r.critical ? 'font-semibold' : ''}`}
    >
      <span>
        {glyphOf(r)}
        {valueText(r, 'total', false, 1)}
      </span>
      <span
        className="text-[11px]"
        style={{ color: t === 'same' ? undefined : TREND_COLORS[t] }}
        title="Variação em relação à Medição"
      >
        {v === 0 ? '—' : formatSignedMm(v, false, 1)}
      </span>
    </button>
  );
}

/**
 * Pontos medidos em grade (alternativa à elevação): linhas são os pavimentos (e a linha de estrutura ou
 * alvenaria), colunas são os arames. Em cada célula, a espessura total (mm) e a variação desde a Medição.
 */
export function PointsTable({
  facade,
  d,
  minLayerMm,
  selectedKey,
  onSelect,
}: {
  facade: Facade;
  d: Decision;
  minLayerMm: number;
  selectedKey: string | null;
  onSelect: (p: MapPoint) => void;
}) {
  const { columns, rows } = useMemo(() => buildGrid(facade, d.points), [facade, d.points]);
  return (
    <Card className="flex min-h-0 flex-1 flex-col space-y-2 p-3">
      <CardTitle
        help={
          <>
            <p>
              Linhas: pavimentos (e a linha de estrutura ou alvenaria). Colunas: arames. Cada célula
              mostra a espessura total em mm e, abaixo, a variação desde a Medição, em verde quando
              a espessura diminui e vermelho quando aumenta.
            </p>
            <p>◆ crítico · ▲ saliente · ▼ reentrância. Clique numa célula para decidir o corte.</p>
          </>
        }
      >
        Pontos medidos (mm)
      </CardTitle>
      <MinThicknessField d={d} minLayerMm={minLayerMm} />
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">
            Espessura total e variação por pavimento e arame, em milímetros
          </caption>
          <thead>
            <tr className="ui-muted">
              <th className="sticky left-0 top-0 z-20 bg-surface py-1 pr-3 text-left font-medium">
                Pavimento
              </th>
              {columns.map((c) => (
                <th
                  key={c.arameId}
                  className="sticky top-0 z-10 bg-surface px-2 py-1 text-right font-medium"
                >
                  {c.rotulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 whitespace-nowrap border-t border-line bg-surface py-1 pr-3 text-left font-medium"
                >
                  {row.label}
                </th>
                {columns.map((c) => {
                  const r = row.cells.get(c.arameId);
                  return (
                    <td key={c.arameId} className="border-t border-line p-0.5">
                      {r ? (
                        <Cell r={r} d={d} selected={r.key === selectedKey} onSelect={onSelect} />
                      ) : (
                        <span className="block px-2 text-right ui-muted">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
