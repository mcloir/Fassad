import type { FacadeQuantities, ThicknessStats } from '@fassad/core';
import { Card } from '../ui/kit';
import { CLASS_LABEL } from '../ui/classes';
import { TREND_COLORS } from '../ui/fixed-colors';
import { formatMmOne } from '../ui/format';
import { roundedDiff, trendOf, type Better } from '../ui/trend';
import { formatM2, formatM3 } from '../ui/units';

interface SliceView {
  q: FacadeQuantities;
  stats: ThicknessStats;
}

interface Metric {
  label: string;
  /** Sentido bom do índice: menos (espessura média, argamassa...) ou mais (camada única). */
  better: Better;
  /** Casas decimais em que a diferença é lida. */
  decimals: number;
  pick: (v: SliceView) => number | null;
  format: (n: number) => string;
}

const area = (
  key: 'cutM2' | 'singleM2' | 'meshM2' | 'outM2',
  label: string,
  better: Better,
): Metric => ({
  label,
  better,
  decimals: 2,
  pick: (v) => v.q[key],
  format: formatM2,
});

/** Os índices do quadro e para que lado é melhor: menos espessura e argamassa; menos corte, tela e fora; mais camada única. */
const METRICS: readonly Metric[] = [
  {
    label: 'Espessura média',
    better: 'lower',
    decimals: 1,
    pick: (v) => v.stats.meanMm,
    format: formatMmOne,
  },
  area('cutM2', CLASS_LABEL.cut, 'lower'),
  area('singleM2', CLASS_LABEL['single-layer'], 'higher'),
  area('meshM2', CLASS_LABEL['layers-with-mesh'], 'lower'),
  area('outM2', CLASS_LABEL['out-of-range'], 'lower'),
  { label: 'Argamassa', better: 'lower', decimals: 3, pick: (v) => v.q.mortarM3, format: formatM3 },
];

/** Diferença pequena e colorida: seta (sobe ou desce), sinal e valor; a cor diz se melhorou ou piorou. */
function Delta({ m, base, now }: { m: Metric; base: SliceView; now: SliceView }) {
  const a = m.pick(base);
  const b = m.pick(now);
  if (a === null || b === null) return <span className="ui-muted">—</span>;
  const diff = roundedDiff(a, b, m.decimals);
  if (diff === 0) return <span className="ui-muted">—</span>;
  const t = trendOf(m.better, a, b, m.decimals);
  const sign = diff > 0 ? '▲ +' : '▼ −';
  return (
    <span
      className="whitespace-nowrap text-[11px] font-medium"
      style={{ color: t === 'same' ? undefined : TREND_COLORS[t] }}
      title={t === 'good' ? 'Melhorou' : 'Piorou'}
    >
      {sign}
      {m.format(Math.abs(diff))}
      <span className="sr-only">{t === 'good' ? ' (melhorou)' : ' (piorou)'}</span>
    </span>
  );
}

/**
 * Quadro de valores da fachada: a medição (sem ajuste nem corte) contra o estado atual, com a diferença de cada
 * índice em verde (melhorou) ou vermelho (piorou). Fica à vista enquanto o usuário altera os parâmetros.
 */
export function MetricsPanel({ base, now }: { base: SliceView; now: SliceView }) {
  return (
    <Card className="shrink-0 space-y-1 p-3">
      <table className="w-full text-xs">
        <caption className="sr-only">Índices da fachada: medição, atual e diferença</caption>
        <thead>
          <tr className="text-left ui-muted">
            <th className="py-0.5 pr-2 font-medium">Índice</th>
            <th className="whitespace-nowrap py-0.5 pr-2 text-right font-medium">Medição</th>
            <th className="whitespace-nowrap py-0.5 pr-2 text-right font-medium">Atual</th>
            <th className="whitespace-nowrap py-0.5 text-right font-medium">Variação</th>
          </tr>
        </thead>
        <tbody>
          {METRICS.map((m) => {
            const a = m.pick(base);
            const b = m.pick(now);
            return (
              <tr key={m.label} className="border-t border-line">
                <td className="py-0.5 pr-2">{m.label}</td>
                <td className="whitespace-nowrap py-0.5 pr-2 text-right tabular-nums">
                  {a === null ? 'sem dado' : m.format(a)}
                </td>
                <td className="whitespace-nowrap py-0.5 pr-2 text-right tabular-nums">
                  {b === null ? 'sem dado' : m.format(b)}
                </td>
                <td className="py-0.5 text-right tabular-nums">
                  <Delta m={m} base={base} now={now} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
