import { useState } from 'react';
import {
  checkPointCut,
  decisionKey,
  finishDistanceMm,
  reliefDeviationMm,
  reliefKind,
  type DecisionPoint,
  type Facade,
} from '@fassad/core';
import { Button, Card, CardTitle, Empty, ErrorText, Field, Input } from '../ui/kit';
import { decimalToField, formatMmOne, parseDecimal } from '../ui/format';
import type { MapPoint } from './MapCanvas';
import { pointLabel } from './MapHover';
import { reliefColor, valueText } from './MapMarkers';
import { MinThicknessField } from './DecisionPanels';
import type { Decision } from './useDecision';

const RELIEF_NAME = {
  protrusion: 'protuberância',
  recess: 'reentrância',
  flush: 'na referência',
} as const;

/** Corte já aceito num ponto (mm), ou 0: vale para qualquer ponto, crítico ou não. */
const cutOf = (d: Decision, p: DecisionPoint) => d.cutOf(p.key);

/** Medida do levantamento, sem o corte aceito: o que o arame leu em campo. */
const surveyedMm = (d: Decision, p: DecisionPoint) => p.point.medidaMm - cutOf(d, p);

/**
 * Corte no ponto escolhido (ADR 0028): mostra a protuberância, deixa digitar a profundidade e, ao aceitar,
 * o mapa de calor e a tabela passam a usar a medida cortada (`m' = m + corte`).
 */
export function PointCutCard({
  d,
  facade,
  row,
  startMm,
  maxCutMm,
}: {
  d: Decision;
  facade: Facade;
  row: DecisionPoint | null;
  startMm: number;
  maxCutMm: number;
}) {
  return (
    <Card className="space-y-2 p-3">
      <CardTitle>Corte no ponto</CardTitle>
      {!row ? (
        <Empty>Clique num ponto do mapa, ou numa linha da tabela, para decidir o corte.</Empty>
      ) : (
        <CutForm
          key={`${row.key}:${cutOf(d, row)}`}
          d={d}
          facade={facade}
          row={row}
          startMm={startMm}
          max={maxCutMm}
        />
      )}
    </Card>
  );
}

function CutForm({
  d,
  facade,
  row,
  startMm,
  max,
}: {
  d: Decision;
  facade: Facade;
  row: DecisionPoint;
  startMm: number;
  max: number;
}) {
  const accepted = cutOf(d, row);
  const [text, setText] = useState(accepted > 0 ? decimalToField(accepted) : '');
  const m0 = surveyedMm(d, row);
  const dev = reliefDeviationMm(m0, startMm);
  const typed = text.trim() === '' ? 0 : parseDecimal(text);
  const error = typed === null ? checkPointCut(NaN, max) : checkPointCut(typed, max);
  const before = row.plannedMm - accepted;
  return (
    <>
      <p className="text-sm">
        Medida do arame ao substrato: <b>{formatMmOne(m0)}</b> —{' '}
        {dev === 0
          ? `na referência de ${formatMmOne(startMm)}`
          : `${RELIEF_NAME[reliefKind(m0, startMm)]} de ${formatMmOne(Math.abs(dev))} em relação à referência de ${formatMmOne(startMm)}`}
        .{' '}
        {row.critical ? (
          <>Ponto crítico: a espessura total aqui é a mínima definida.</>
        ) : (
          <>
            Espessura total sem corte: <b>{formatMmOne(before)}</b>.
          </>
        )}
      </p>
      <Field label="Profundidade do corte (mm)" hint="Zero ou vazio remove o corte.">
        <Input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : (
        typed !== null && (
          <CutPreview d={d} facade={facade} row={row} m0={m0} typed={typed} startMm={startMm} />
        )
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={error !== null || typed === null || typed === accepted}
          onClick={() => d.setCut(row.point, typed)}
        >
          Aceitar corte
        </Button>
        <Button
          variant="secondary"
          disabled={accepted === 0}
          onClick={() => d.setCut(row.point, null)}
        >
          Remover corte
        </Button>
      </div>
    </>
  );
}

/** Efeito do corte digitado: no ponto comum só ele muda; no crítico o Δ muda e a fachada toda se recalcula. */
function CutPreview({
  d,
  facade,
  row,
  m0,
  typed,
  startMm,
}: {
  d: Decision;
  facade: Facade;
  row: DecisionPoint;
  m0: number;
  typed: number;
  startMm: number;
}) {
  if (!row.critical) {
    return (
      <p className="text-sm">
        Depois do corte: <b>{formatMmOne(m0 + typed)}</b> do arame; espessura total{' '}
        <b>{formatMmOne(row.plannedMm - cutOf(d, row) + typed)}</b>.
      </p>
    );
  }
  const s = d.previewCut(row.point, typed);
  const r = s?.delta;
  const moved = s ? d.points.find((p) => p.key === decisionKey(s.point)) : undefined;
  return (
    <div className="space-y-1 text-sm">
      <p>
        Depois do corte: <b>{formatMmOne(m0 + typed)}</b> do arame.
      </p>
      {r?.ok && moved && !moved.critical && (
        <p>
          Com este corte o ponto crítico passa a ser <b>{pointLabel(facade, moved)}</b>, o novo mais
          saliente, e as espessuras de toda a fachada se recalculam a partir dele.
        </p>
      )}
      {r?.ok ? (
        <p>
          Ponto crítico: o Δ passa de <b>{formatMmOne(d.delta)}</b> para{' '}
          <b>{formatMmOne(r.deltaMm)}</b> (acabamento a{' '}
          {formatMmOne(finishDistanceMm(startMm, r.deltaMm))} do arame guia) e a fachada inteira se
          recalcula.
        </p>
      ) : (
        <ErrorText>{r ? r.erro : ''}</ErrorText>
      )}
    </div>
  );
}

/** Todos os pontos medidos em tabela (alternativa à elevação): relevo, corte e espessura total. */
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
  const rows = [...d.points].sort((a, b) => a.plannedMm - b.plannedMm);
  return (
    <Card className="space-y-2 p-3">
      <CardTitle
        help={
          <p>
            Do mais fino ao mais espesso. Relevo = medição − referência: negativo (vermelho) é
            protuberância, positivo (verde) é reentrância. Escolha uma linha para decidir o corte no
            cartão ao lado.
          </p>
        }
      >
        Pontos medidos
      </CardTitle>
      <MinThicknessField d={d} minLayerMm={minLayerMm} />
      <div className="max-h-[70vh] overflow-auto lg:max-h-none">
        <table className="w-full text-sm">
          <caption className="sr-only">Pontos medidos, com relevo, corte e espessura total</caption>
          <thead className="sticky top-0 bg-surface">
            <tr className="text-left ui-muted">
              <th className="py-1 pr-3 font-medium">Ponto</th>
              <th className="whitespace-nowrap py-1 pr-3 text-right font-medium">Do arame</th>
              <th className="hidden whitespace-nowrap py-1 pr-3 font-medium sm:table-cell">
                Relevo
              </th>
              <th className="whitespace-nowrap py-1 pr-3 text-right font-medium">Corte</th>
              <th className="whitespace-nowrap py-1 text-right font-medium">Espessura total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const cut = cutOf(d, r);
              return (
                <tr key={r.key} className={r.key === selectedKey ? 'bg-accent/10' : ''}>
                  <td className="py-1 pr-3">
                    <button
                      type="button"
                      className="min-h-control text-left font-medium text-accent hover:underline"
                      onClick={() => onSelect({ xMm: r.point.xMm, yMm: r.point.yMm })}
                    >
                      {pointLabel(facade, r)}
                    </button>
                    {r.critical && <span className="ml-2 text-xs ui-muted">◆ crítico</span>}
                  </td>
                  <td className="whitespace-nowrap py-1 pr-3 text-right tabular-nums">
                    {valueText(r, 'raw')}
                  </td>
                  <td
                    className="hidden whitespace-nowrap py-1 pr-3 text-right tabular-nums sm:table-cell"
                    style={{ color: reliefColor(r) ?? undefined }}
                  >
                    {valueText(r, 'relief')}
                  </td>
                  <td className="whitespace-nowrap py-1 pr-3 text-right tabular-nums">
                    {cut > 0 ? formatMmOne(cut) : '—'}
                  </td>
                  <td className="whitespace-nowrap py-1 text-right tabular-nums">
                    {valueText(r, 'total')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
