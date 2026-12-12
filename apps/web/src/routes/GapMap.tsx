import { useId } from 'react';
import { facadeHeightMm, GAP_KINDS, type Facade, type GapRegion } from '@fassad/core';
import { formatM } from '../ui/units';
import { GAP_STYLE } from './scenario-labels';

const points = (poly: GapRegion['poligono']) => poly.map((p) => `${p.xMm},${p.yMm}`).join(' ');

/**
 * Elevação da fachada com as lacunas do cenário. Cada tipo tem traço e hachura próprios (e a
 * legenda traz o nome), então o mapa não depende só da cor.
 */
export function GapMap({
  facade,
  regions,
  title,
}: {
  facade: Facade;
  regions: GapRegion[];
  title: string;
}) {
  const hatch = useId();
  const w = facade.larguraMm;
  const h = facadeHeightMm(facade);
  if (!(w > 0) || !(h > 0)) return null;
  const cell = Math.max(w, h) / 50;
  const present = GAP_KINDS.filter((k) => regions.some((r) => r.kind === k));
  return (
    <figure className="space-y-2">
      <svg
        role="img"
        aria-label={`${title}: elevação de ${formatM(w)} por ${formatM(h)} com ${regions.length} regiões de lacuna.`}
        viewBox={`0 0 ${w} ${h}`}
        className="max-h-[24rem] w-full text-slate-600 dark:text-slate-300"
      >
        <defs>
          <pattern id={hatch} width={cell} height={cell} patternUnits="userSpaceOnUse">
            <path d={`M0,${cell} L${cell},0`} stroke="currentColor" strokeWidth={cell / 8} />
          </pattern>
        </defs>
        <g transform={`translate(0,${h}) scale(1,-1)`}>
          <rect width={w} height={h} className="fill-surface" />
          {facade.vaos.map((v) => (
            <polygon
              key={v.id}
              points={points(v.poligono)}
              className="fill-slate-300 dark:fill-slate-700"
            />
          ))}
          {regions.map((r, i) => {
            const st = GAP_STYLE[r.kind];
            return (
              <polygon
                key={i}
                points={points(r.poligono)}
                fill={st.hatch ? `url(#${hatch})` : 'none'}
                className="stroke-negative"
                strokeWidth={1.5}
                strokeDasharray={st.dash}
                vectorEffect="non-scaling-stroke"
              >
                <title>{`${st.label}: ${r.areaM2} m²`}</title>
              </polygon>
            );
          })}
          {facade.pavimentos.slice(1).map((p) => (
            <line
              key={p.id}
              x1={0}
              x2={w}
              y1={p.cotaMm}
              y2={p.cotaMm}
              className="stroke-slate-400 dark:stroke-slate-500"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <rect
            width={w}
            height={h}
            fill="none"
            className="stroke-slate-700 dark:stroke-slate-200"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      </svg>
      {present.length > 0 && (
        <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs ui-muted">
          {present.map((k) => (
            <span key={k}>{GAP_STYLE[k].label}</span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
