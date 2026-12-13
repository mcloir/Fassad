import type { FacadeQuantities, Inspection, Surface } from '@fassad/core';
import { Card, Empty } from '../ui/kit';
import { CLASS_LABEL, KIND_LABEL, KIND_STYLES, swatchStyle } from '../ui/classes';
import { HEAT_GRADIENT, RAMP_GRADIENT, thicknessRange, type MapMode } from '../ui/map-draw';
import { formatMm, formatMmOne as oneDecimal } from '../ui/format';
import { formatLevel, formatM2 } from '../ui/units';

const AREA_OF: Record<number, keyof FacadeQuantities | null> = {
  0: 'noDataM2',
  1: 'openingM2',
  2: 'cutM2',
  3: 'singleM2',
  4: 'meshM2',
  5: 'outM2',
};

/** Faixas de espessura de cada classe, com os limites do perfil (o mapa de calor não tem cor por classe). */
function thresholds(s: Surface): Array<[string, string]> {
  const { minLayerMm: lo, maxLayerMm: mid, maxTotalMm: hi } = s.layers;
  return [
    [CLASS_LABEL.cut, `abaixo de ${formatMm(lo)}`],
    [CLASS_LABEL['single-layer'], `de ${formatMm(lo)} a ${formatMm(mid)}`],
    [CLASS_LABEL['layers-with-mesh'], `acima de ${formatMm(mid)} até ${formatMm(hi)}`],
    [CLASS_LABEL['out-of-range'], `acima de ${formatMm(hi)}`],
  ];
}

/** Legenda do mapa: rampa em mm (espessura) e as classes com cor, hachura, rótulo e área. */
export function MapLegend({
  surface,
  q,
  mode,
}: {
  surface: Surface;
  q: FacadeQuantities;
  mode: MapMode;
}) {
  const range = thicknessRange(surface);
  return (
    <Card className="space-y-3">
      <h2>Legenda</h2>
      {mode !== 'classes' && (
        <div className="space-y-1">
          <p className="text-sm font-medium">
            {mode === 'heat'
              ? 'Espessura t (mm): mais fino à esquerda, mais espesso à direita'
              : 'Espessura t (mm)'}
          </p>
          <div
            className="h-3 rounded-sm border border-line"
            style={{ backgroundImage: mode === 'heat' ? HEAT_GRADIENT : RAMP_GRADIENT }}
            aria-hidden
          />
          <div className="flex justify-between text-xs tabular-nums ui-muted">
            <span>{range ? oneDecimal(range[0]) : '—'}</span>
            <span>{range ? oneDecimal(range[1]) : '—'}</span>
          </div>
          <p className="text-xs ui-muted">
            A escala cobre as células do mapa; um ponto medido isolado pode ficar um pouco fora
            dela.
          </p>
          <ul className="space-y-0.5 pt-1 text-xs">
            {thresholds(surface).map(([name, text]) => (
              <li key={name}>
                <span className="font-medium">{name}:</span>{' '}
                <span className="tabular-nums">{text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="space-y-2">
        {KIND_STYLES.filter((k) => mode === 'classes' || k.series === null).map((k) => (
          <li key={k.kind} className="flex items-center gap-2 text-sm">
            <span className="h-4 w-6 shrink-0 rounded-sm" style={swatchStyle(k)} aria-hidden />
            <span className="flex-1">{k.label}</span>
            <span className="whitespace-nowrap tabular-nums ui-muted">
              {formatM2(q[AREA_OF[k.kind]!] as number)}
            </span>
          </li>
        ))}
      </ul>
      {mode !== 'classes' && (
        <p className="text-xs ui-muted">
          Neste modo as classes não têm cor própria: troque para "Classes" para vê-las com cor e
          hachura.
        </p>
      )}
    </Card>
  );
}

/** Ponto inspecionado: posição, pavimento, base, medida, espessura, classe e camadas. */
export function Inspector({ info }: { info: Inspection | null }) {
  if (!info) {
    return (
      <Card>
        <h2 className="mb-2">Ponto inspecionado</h2>
        <Empty>Clique no mapa, ou use as setas do teclado, para inspecionar um ponto.</Empty>
      </Card>
    );
  }
  const rows: Array<[string, string]> = [
    ['Posição x', formatLevel(info.xMm)],
    ['Posição y', formatLevel(info.yMm)],
    ['Pavimento', info.floorName ?? 'Fora de qualquer pavimento'],
    ['Classe', KIND_LABEL[info.kind]],
  ];
  if (info.thicknessMm !== null) {
    rows.push(
      ['Medida em campo (interpolada)', formatMm(info.measureMm!)],
      ['Espessura t', formatMm(info.thicknessMm)],
    );
  }
  if (info.cutDepthMm !== null) rows.push(['A remover da base', formatMm(info.cutDepthMm)]);
  const note: Partial<Record<Inspection['kind'], string>> = {
    opening: 'Vão: não recebe revestimento, por isso não há espessura.',
    'no-data':
      'Sem dado: falta medida nos arames ou pavimentos em volta, ou o ponto está além dos arames extremos.',
  };
  const plan = info.plan;
  if (plan && plan.layersMm.length > 0) {
    rows.push([
      plan.layersMm.length === 1 ? 'Camada' : 'Camadas (cheia + final)',
      plan.layersMm.map(formatMm).join(' + '),
    ]);
    if (plan.meshFromFaceMm !== null) {
      rows.push([
        'Tela de reforço',
        `no meio da camada final, a ${formatMm(plan.meshFromFaceMm)} da face`,
      ]);
    }
  }
  return (
    <Card className="space-y-2">
      <h2>Ponto inspecionado</h2>
      <dl aria-live="polite" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="ui-muted">{k}</dt>
            <dd className="tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {note[info.kind] && <p className="text-xs ui-muted">{note[info.kind]}</p>}
      {plan && !plan.feasible && plan.kind === 'layers-with-mesh' && (
        <p className="text-sm text-attention">
          Atenção: a camada cheia não cabe entre o mínimo e o máximo de uma camada do perfil.
        </p>
      )}
    </Card>
  );
}
