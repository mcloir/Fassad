import { useState } from 'react';
import {
  checkPointCut,
  decisionKey,
  reliefDeviationMm,
  reliefKind,
  type DecisionPoint,
  type Facade,
} from '@fassad/core';
import { Button, Card, Empty, ErrorText, Field, Input } from '../ui/kit';
import { decimalToField, formatMmOne, parseDecimal } from '../ui/format';
import type { MapPoint } from './MapCanvas';
import { valueText } from './MapMarkers';
import type { Decision } from './useDecision';

const RELIEF_NAME = {
  protrusion: 'protuberância',
  recess: 'reentrância',
  flush: 'na referência',
} as const;

/** Corte já aceito num ponto (mm), ou 0; o do ponto crítico vive no Δ, não aqui. */
const cutOf = (d: Decision, p: DecisionPoint) =>
  p.critical ? 0 : (d.cuts.find((c) => decisionKey(c) === p.key)?.cortesMm ?? 0);

/** Medida do levantamento, sem o corte aceito: o que o arame leu em campo. */
const surveyedMm = (d: Decision, p: DecisionPoint) => p.point.medidaMm - cutOf(d, p);

/**
 * Corte no ponto escolhido (ADR 0028): mostra a protuberância, deixa digitar a profundidade e, ao aceitar,
 * o mapa de calor e a tabela passam a usar a medida cortada (`m' = m + corte`).
 */
export function PointCutCard({
  d,
  row,
  startMm,
  maxCutMm,
}: {
  d: Decision;
  row: DecisionPoint | null;
  startMm: number;
  maxCutMm: number;
}) {
  return (
    <Card className="space-y-3">
      <h2>Corte no ponto</h2>
      {!row ? (
        <Empty>Clique num ponto do mapa, ou numa linha da tabela, para decidir o corte.</Empty>
      ) : row.critical ? (
        <p className="text-sm">
          Este é o ponto crítico: o corte dele se decide no cartão «Ponto crítico», porque define o
          plano de acabamento da fachada.
        </p>
      ) : (
        <CutForm
          key={`${row.key}:${cutOf(d, row)}`}
          d={d}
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
  row,
  startMm,
  max,
}: {
  d: Decision;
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
        . Espessura total sem corte: <b>{formatMmOne(before)}</b>.
      </p>
      <Field label="Profundidade do corte (mm)" hint="Zero ou vazio remove o corte.">
        <Input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : (
        typed !== null && (
          <p className="text-sm">
            Depois do corte: <b>{formatMmOne(m0 + typed)}</b> do arame; espessura total{' '}
            <b>{formatMmOne(before + typed)}</b>.
          </p>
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

/** Todos os pontos medidos em tabela (alternativa à elevação): relevo, corte e espessura total. */
export function PointsTable({
  facade,
  d,
  startMm,
  selectedKey,
  onSelect,
}: {
  facade: Facade;
  d: Decision;
  startMm: number;
  selectedKey: string | null;
  onSelect: (p: MapPoint) => void;
}) {
  const wires = new Map(facade.arames.map((w) => [w.id, w.rotulo]));
  const floors = new Map(facade.pavimentos.map((p) => [p.id, p.nome]));
  const pms = new Map(facade.pontosMedicao.map((p) => [p.id, p.nome]));
  const rows = [...d.points].sort((a, b) => a.plannedMm - b.plannedMm);
  return (
    <Card className="space-y-3">
      <h2>Pontos medidos</h2>
      <p className="text-xs ui-muted">
        Do mais fino ao mais espesso. Escolha uma linha para decidir o corte no cartão ao lado.
      </p>
      <div className="max-h-[70vh] overflow-auto">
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
              const dev = reliefDeviationMm(surveyedMm(d, r), startMm);
              const cut = cutOf(d, r);
              return (
                <tr key={r.key} className={r.key === selectedKey ? 'bg-accent/10' : ''}>
                  <td className="py-1 pr-3">
                    <button
                      type="button"
                      className="min-h-control text-left font-medium text-accent hover:underline"
                      onClick={() => onSelect({ xMm: r.point.xMm, yMm: r.point.yMm })}
                    >
                      {wires.get(r.point.arameId)} · {floors.get(r.point.pavimentoId)}
                      {pms.size > 1 && ` · ${pms.get(r.point.base)}`}
                    </button>
                    {r.critical && <span className="ml-2 text-xs ui-muted">◆ crítico</span>}
                  </td>
                  <td className="whitespace-nowrap py-1 pr-3 text-right tabular-nums">
                    {valueText(r, 'raw')}
                  </td>
                  <td className="hidden whitespace-nowrap py-1 pr-3 tabular-nums sm:table-cell">
                    {dev === 0
                      ? '—'
                      : `${formatMmOne(Math.abs(dev))} ${RELIEF_NAME[reliefKind(surveyedMm(d, r), startMm)]}`}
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
