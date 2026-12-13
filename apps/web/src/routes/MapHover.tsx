import { inspectAt, type Surface } from '@fassad/core';
import { KIND_LABEL } from '../ui/classes';
import { formatMm } from '../ui/format';
import { formatLevel } from '../ui/units';

export interface HoverAt {
  xMm: number;
  yMm: number;
  /** Posição do cursor dentro do mapa, em px, e tamanho do mapa para virar o balão de lado. */
  px: number;
  py: number;
  boxW: number;
}

const TIP_W = 208;

/** Balão pequeno com os dados do ponto sob o cursor (o detalhe completo continua no clique). */
export function HoverTip({ surface, at }: { surface: Surface; at: HoverAt }) {
  const info = inspectAt(surface, at.xMm, at.yMm);
  if (!info) return null;
  const rows: Array<[string, string]> = [
    ['Classe', KIND_LABEL[info.kind]],
    ['Pavimento', info.floorName ?? 'fora de pavimento'],
    ['Altura', formatLevel(info.yMm)],
  ];
  if (info.thicknessMm !== null) {
    rows.push(['Espessura t', formatMm(info.thicknessMm)], ['Medida', formatMm(info.measureMm!)]);
  }
  if (info.cutDepthMm !== null) rows.push(['A remover', formatMm(info.cutDepthMm)]);
  const layers = info.plan?.layersMm ?? [];
  if (layers.length > 0) rows.push(['Camadas', layers.map(formatMm).join(' + ')]);
  const left = at.px + 14 + TIP_W > at.boxW ? at.px - 14 - TIP_W : at.px + 14;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 rounded-lg border border-line bg-raised p-2 text-xs shadow-lg"
      style={{ left: Math.max(0, left), top: at.py + 14, width: TIP_W }}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="ui-muted">{k}</dt>
            <dd className="text-right tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
