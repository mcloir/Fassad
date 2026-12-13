import { facadeHeightMm, GAP_KINDS, type Facade, type GapKind, type GapRegion } from '@fassad/core';
import { ElevationSvg, polygonPoints } from '../ui/Elevation';
import { formatM } from '../ui/units';
import { GAP_STYLE } from './scenario-labels';

/** Amostra do traço e da hachura da lacuna, igual ao desenho do mapa. */
function GapSwatch({ kind }: { kind: GapKind }) {
  const st = GAP_STYLE[kind];
  return (
    <span
      aria-hidden
      className="inline-block h-3 w-5 shrink-0 border-2 border-negative text-negative"
      style={{
        borderStyle:
          st.dash === undefined ? 'solid' : st.dash.startsWith('3') ? 'dotted' : 'dashed',
        backgroundImage: st.hatch
          ? 'repeating-linear-gradient(45deg, currentColor 0 1px, transparent 1px 4px)'
          : undefined,
      }}
    />
  );
}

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
  const w = facade.larguraMm;
  const h = facadeHeightMm(facade);
  if (!(w > 0) || !(h > 0)) return null;
  const present = GAP_KINDS.filter((k) => regions.some((r) => r.kind === k));
  return (
    <figure className="space-y-2">
      <ElevationSvg
        widthMm={w}
        heightMm={h}
        hatchDivisor={8}
        role="img"
        aria-label={`${title}: elevação de ${formatM(w)} por ${formatM(h)} com ${regions.length} regiões de lacuna.`}
        className="max-h-[24rem] w-full text-slate-600 dark:text-slate-300"
      >
        {(hatch) => (
          <>
            <rect width={w} height={h} className="fill-surface" />
            {facade.vaos.map((v) => (
              <polygon
                key={v.id}
                points={polygonPoints(v.poligono)}
                className="fill-slate-300 dark:fill-slate-700"
              />
            ))}
            {regions.map((r, i) => {
              const st = GAP_STYLE[r.kind];
              return (
                <polygon
                  key={i}
                  points={polygonPoints(r.poligono)}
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
          </>
        )}
      </ElevationSvg>
      {present.length > 0 && (
        <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs ui-muted">
          {present.map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <GapSwatch kind={k} />
              {GAP_STYLE[k].label}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
