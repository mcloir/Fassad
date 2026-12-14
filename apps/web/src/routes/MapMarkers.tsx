import type { DecisionPoint } from '@fassad/core';
import { formatMmOne, formatNumberOne, formatSignedMm } from '../ui/format';
import { RELIEF_COLORS } from '../ui/fixed-colors';

export type ValueMode = 'total' | 'raw' | 'relief' | 'none';

export const VALUE_MODES: ReadonlyArray<{ value: ValueMode; label: string }> = [
  { value: 'total', label: 'Espessura total' },
  { value: 'raw', label: 'Distância ao arame' },
  { value: 'relief', label: 'Relevo' },
  { value: 'none', label: 'Nenhum' },
];

/** Cor do relevo: vermelho na protuberância (negativo), verde na reentrância (positivo); null se zero. */
export const reliefColor = (d: DecisionPoint): string | null =>
  d.point.tMm < 0 ? RELIEF_COLORS.protrusion : d.point.tMm > 0 ? RELIEF_COLORS.recess : null;

/**
 * Texto do valor de um ponto no modo escolhido (vazio em "Nenhum"). `units` liga a unidade (mm). O relevo
 * é medição − referência, com sinal: negativo é protuberância, positivo é reentrância.
 */
export function valueText(d: DecisionPoint, mode: ValueMode, units = true): string {
  if (mode === 'none') return '';
  if (mode === 'relief') return formatSignedMm(d.point.tMm, units);
  const v = mode === 'raw' ? d.point.medidaMm : d.plannedMm;
  return units ? formatMmOne(v) : formatNumberOne(v);
}

interface Placed {
  x: number;
  y: number;
  anchor: 'start' | 'end';
}

/**
 * Posição de cada rótulo sem sobrepor outro: tenta à direita-acima, à direita-abaixo, à esquerda-acima
 * e à esquerda-abaixo; se nenhuma couber, o rótulo é omitido (o valor segue na tabela de pontos).
 * Os primeiros da lista têm prioridade (selecionado e encaixado, depois crítico e extremos).
 */
function placeLabels(
  items: ReadonlyArray<{ key: string; x: number; y: number; text: string }>,
): Map<string, Placed> {
  const out = new Map<string, Placed>();
  const boxes: Array<[number, number, number, number]> = [];
  const hits = (b: [number, number, number, number]) =>
    boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  for (const it of items) {
    const w = it.text.length * 6.4 + 4;
    const tries: Placed[] = [
      { x: it.x + 9, y: it.y - 7, anchor: 'start' },
      { x: it.x + 9, y: it.y + 15, anchor: 'start' },
      { x: it.x - 9, y: it.y - 7, anchor: 'end' },
      { x: it.x - 9, y: it.y + 15, anchor: 'end' },
    ];
    for (const t of tries) {
      const x0 = t.anchor === 'start' ? t.x : t.x - w;
      const box: [number, number, number, number] = [x0, t.y - 11, x0 + w, t.y + 3];
      if (hits(box)) continue;
      boxes.push(box);
      out.set(it.key, t);
      break;
    }
  }
  return out;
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
  units,
  showAll,
  selectedKey,
  snapKey,
}: {
  points: readonly DecisionPoint[];
  widthPx: number;
  heightPx: number;
  size: { widthMm: number; heightMm: number };
  mode: ValueMode;
  /** Mostra a unidade (mm) junto dos valores. */
  units: boolean;
  /** Rótulo em todos os pontos (os que couberem) e não só nos destacados. */
  showAll: boolean;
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
  const wanted = (d: DecisionPoint) =>
    showAll || special(d) || d.key === selectedKey || d.key === snapKey;
  const rank = (d: DecisionPoint) =>
    d.key === selectedKey || d.key === snapKey ? 0 : d.critical ? 1 : 2 + (d.extreme?.order ?? 9);
  const placed = placeLabels(
    points
      .filter((d) => wanted(d) && valueText(d, mode, units) !== '')
      .sort((a, b) => rank(a) - rank(b))
      .map((d) => ({ key: d.key, ...at(d), text: valueText(d, mode, units) })),
  );
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      viewBox={`0 0 ${widthPx} ${heightPx}`}
      aria-hidden
    >
      {ordered.map((d) => {
        const { x, y } = at(d);
        const label = placed.has(d.key) ? valueText(d, mode, units) : '';
        const pos = placed.get(d.key);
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
                x={pos ? pos.x - x : 9}
                y={pos ? pos.y - y : -7}
                textAnchor={pos?.anchor ?? 'start'}
                className={
                  mode === 'relief' && reliefColor(d)
                    ? 'text-[11px]'
                    : 'fill-slate-900 text-[11px] dark:fill-slate-100'
                }
                style={
                  mode === 'relief' && reliefColor(d) ? { ...HALO, fill: reliefColor(d)! } : HALO
                }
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
