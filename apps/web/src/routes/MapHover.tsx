import { inspectAt, type DecisionPoint, type Facade, type Surface } from '@fassad/core';
import { KIND_LABEL } from '../ui/classes';
import { formatMm, formatMmOne } from '../ui/format';
import { formatLevel } from '../ui/units';
import { reliefColor, valueText } from './MapMarkers';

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
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 rounded-lg border border-line bg-raised p-2 text-xs shadow-lg"
      style={{ left: tipLeft(at), top: at.py + 14, width: TIP_W }}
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

/** Posição do balão: ao lado do cursor, virando para a esquerda perto da borda direita. */
const tipLeft = (at: HoverAt) =>
  Math.max(0, at.px + 14 + TIP_W > at.boxW ? at.px - 14 - TIP_W : at.px + 14);

/**
 * Balão do ponto capturado pelo ímã: mostra os valores do PONTO medido (não os do lugar sob o cursor) e
 * fica enquanto o cursor estiver no mapa, inclusive depois do clique.
 */
export function PointTip({
  at,
  point,
  label,
  cutMm,
}: {
  at: HoverAt;
  point: DecisionPoint;
  label: string;
  cutMm: number;
}) {
  const rows: Array<[string, string]> = [
    ['Distância ao arame', valueText(point, 'raw')],
    ['Relevo', valueText(point, 'relief')],
  ];
  if (cutMm > 0) rows.push(['Corte', formatMmOne(cutMm)]);
  rows.push(['Espessura total', valueText(point, 'total')]);
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 rounded-lg border border-line bg-raised p-2 text-xs shadow-lg"
      style={{ left: tipLeft(at), top: at.py + 14, width: TIP_W }}
    >
      <p className="mb-1 font-medium">{label}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="ui-muted">{k}</dt>
            <dd
              className="text-right tabular-nums"
              style={k === 'Relevo' ? { color: reliefColor(point) ?? undefined } : undefined}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Nome do ponto medido: arame · pavimento (e ponto de medição, se houver mais de um). */
export function pointLabel(facade: Facade, d: DecisionPoint): string {
  const wire = facade.arames.find((w) => w.id === d.point.arameId)?.rotulo ?? '';
  const floor = facade.pavimentos.find((p) => p.id === d.point.pavimentoId)?.nome ?? '';
  const pm =
    facade.pontosMedicao.length > 1
      ? facade.pontosMedicao.find((p) => p.id === d.point.base)?.nome
      : null;
  return [wire, floor, pm].filter(Boolean).join(' · ');
}

/** Balão do mapa: o do ponto capturado pelo ímã, ou o do lugar sob o cursor quando nada está capturado. */
export function MapTip({
  hover,
  snapped,
  surface,
  facade,
  cutOf,
}: {
  hover: HoverAt | null;
  snapped: DecisionPoint | null;
  surface: Surface;
  facade: Facade;
  cutOf: (key: string) => number;
}) {
  if (!hover) return null;
  if (!snapped) return <HoverTip surface={surface} at={hover} />;
  return (
    <PointTip
      at={hover}
      point={snapped}
      label={pointLabel(facade, snapped)}
      cutMm={cutOf(snapped.key)}
    />
  );
}
