import type { DecisionPoint } from '@fassad/core';
import { formatMm, formatMmOne } from '../ui/format';

export type ValueMode = 'total' | 'raw' | 'none';

export const VALUE_MODES: ReadonlyArray<{ value: ValueMode; label: string }> = [
  { value: 'total', label: 'Espessura total' },
  { value: 'raw', label: 'Medida bruta' },
  { value: 'none', label: 'Nenhum' },
];

/** Texto do valor de um ponto no modo escolhido (vazio em "Nenhum"). */
export function valueText(d: DecisionPoint, mode: ValueMode): string {
  if (mode === 'none') return '';
  return mode === 'raw' ? formatMmOne(d.point.medidaMm) : formatMm(d.plannedMm);
}

const HALO = { stroke: 'var(--color-surface)', strokeWidth: 3, paintOrder: 'stroke' } as const;

function Glyph({ d, r }: { d: DecisionPoint; r: number }) {
  const outline = { stroke: 'var(--color-surface)', strokeWidth: 1.5 };
  if (d.critical) {
    return (
      <polygon points={`0,${-r} ${r},0 0,${r} ${-r},0`} className="fill-attention" {...outline} />
    );
  }
  if (d.extreme?.kind === 'protruding') {
    return (
      <polygon points={`0,${-r} ${r},${r} ${-r},${r}`} className="fill-negative" {...outline} />
    );
  }
  if (d.extreme?.kind === 'deep') {
    return (
      <polygon points={`${-r},${-r} ${r},${-r} 0,${r}`} className="fill-accent" {...outline} />
    );
  }
  return <circle r={r} className="fill-slate-700 dark:fill-slate-200" {...outline} />;
}

/**
 * Pontos medidos sobre o mapa: ● medido, ▲ saliente (1 a 3), ▼ reentrância (1 a 3), ◆ crítico. A forma
 * diz o tipo (a cor não é a única pista). Rótulo no crítico, nos extremos, no selecionado e no que o
 * ímã segura. Não recebe cliques: quem seleciona é o mapa (e o ímã).
 */
export function MapMarkers({
  points,
  widthPx,
  heightPx,
  size,
  mode,
  selectedKey,
  snapKey,
}: {
  points: readonly DecisionPoint[];
  widthPx: number;
  heightPx: number;
  size: { widthMm: number; heightMm: number };
  mode: ValueMode;
  selectedKey: string | null;
  snapKey: string | null;
}) {
  if (widthPx <= 0 || heightPx <= 0) return null;
  const at = (d: DecisionPoint) => ({
    x: (d.point.xMm / size.widthMm) * widthPx,
    y: (1 - d.point.yMm / size.heightMm) * heightPx,
  });
  const special = (d: DecisionPoint) => d.critical || d.extreme !== null;
  const ordered = [...points].sort((a, b) => Number(special(a)) - Number(special(b)));
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      viewBox={`0 0 ${widthPx} ${heightPx}`}
      aria-hidden
    >
      {ordered.map((d) => {
        const { x, y } = at(d);
        const on = d.key === selectedKey || d.key === snapKey;
        const label = special(d) || on ? valueText(d, mode) : '';
        return (
          <g key={d.key} transform={`translate(${x} ${y})`}>
            {d.key === snapKey && (
              <circle r={14} fill="none" strokeWidth={2} className="stroke-accent" />
            )}
            {d.key === selectedKey && (
              <circle
                r={10}
                fill="none"
                strokeWidth={2}
                className="stroke-slate-900 dark:stroke-slate-100"
              />
            )}
            <Glyph d={d} r={special(d) ? 6 : 3} />
            {label && (
              <text
                x={9}
                y={-7}
                className="fill-slate-900 text-[11px] dark:fill-slate-100"
                style={HALO}
              >
                {label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
