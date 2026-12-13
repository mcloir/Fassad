import { useState } from 'react';
import {
  SNAP_RADIUS_PX,
  distanceAfterCutMm,
  finishDistanceMm,
  reliefDeviationMm,
  reliefKind,
  surveyPoints,
  type DecisionPoint,
  type Facade,
} from '@fassad/core';
import { Button, Card, ErrorText, Field, Input, Segmented, Select } from '../ui/kit';
import { formatMmOne, parseDecimal } from '../ui/format';
import type { MapPoint } from './MapCanvas';
import { VALUE_MODES, valueText } from './MapMarkers';
import type { Decision } from './useDecision';

const GLYPH_NOTE = '● medido · ▲ saliente (1 a 3) · ▼ reentrância (1 a 3) · ◆ crítico';

function kindText(d: DecisionPoint): string {
  if (d.critical) return '◆ Crítico';
  if (d.extreme?.kind === 'protruding') return `▲ Saliente ${d.extreme.order}`;
  if (d.extreme?.kind === 'deep') return `▼ Reentrância ${d.extreme.order}`;
  return '●';
}

function ExtremesFilter({ facade, d }: { facade: Facade; d: Decision }) {
  const surveyed = surveyPoints(facade.pontosMedicao);
  if (surveyed.length < 2) return null;
  return (
    <Field label="Extremos entre">
      <Select
        value={d.extremesBase ?? ''}
        onChange={(e) => d.setExtremesBase(e.target.value || null)}
      >
        <option value="">Todos os pontos de medição</option>
        {surveyed.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Marcadores, valor exibido, ímã e a tabela de todos os pontos (alternativa acessível ao mapa). */
export function PointsCard({
  facade,
  d,
  selectedKey,
  onSelect,
}: {
  facade: Facade;
  d: Decision;
  selectedKey: string | null;
  onSelect: (p: MapPoint) => void;
}) {
  const wires = new Map(facade.arames.map((w) => [w.id, w.rotulo]));
  const floors = new Map(facade.pavimentos.map((p) => [p.id, p.nome]));
  const pms = new Map(facade.pontosMedicao.map((p) => [p.id, p.nome]));
  const [all, setAll] = useState(false);
  const sorted = [...d.points].sort((a, b) => a.plannedMm - b.plannedMm);
  const highlighted = (r: DecisionPoint) =>
    r.critical || r.extreme !== null || r.key === selectedKey;
  const rows = all ? sorted : sorted.filter(highlighted);
  return (
    <Card className="space-y-3">
      <h2>Pontos medidos</h2>
      <p className="text-xs ui-muted">{GLYPH_NOTE}</p>
      <div className="max-w-full overflow-x-auto">
        <Segmented
          label="Valor mostrado nos pontos"
          value={d.valueMode}
          onChange={d.setValueMode}
          options={VALUE_MODES}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={d.magnet ? 'primary' : 'secondary'}
          aria-pressed={d.magnet}
          onClick={() => d.setMagnet(!d.magnet)}
        >
          Ímã {d.magnet ? 'ligado' : 'desligado'}
        </Button>
        <p className="text-xs ui-muted">
          Atrai o cursor a {SNAP_RADIUS_PX} px do ponto; segure Alt para soltar. Com o ímã ligado,
          as setas saltam de ponto em ponto.
        </p>
      </div>
      <ExtremesFilter facade={facade} d={d} />
      <Button variant="secondary" onClick={() => setAll(!all)} aria-pressed={all}>
        {all ? 'Mostrar só os destacados' : `Mostrar todos os ${sorted.length} pontos`}
      </Button>
      <div className="max-h-72 overflow-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Pontos medidos, do mais saliente ao mais profundo</caption>
          <thead className="sticky top-0 bg-surface">
            <tr className="text-left ui-muted">
              <th className="py-1 pr-3 font-medium">Tipo</th>
              <th className="py-1 pr-3 font-medium">Ponto</th>
              <th className="hidden whitespace-nowrap py-1 pr-3 text-right font-medium sm:table-cell">
                Do arame
              </th>
              <th className="whitespace-nowrap py-1 text-right font-medium">Espessura total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.key} className={r.key === selectedKey ? 'bg-accent/10' : ''}>
                <td className="py-1 pr-3 whitespace-nowrap">{kindText(r)}</td>
                <td className="py-1 pr-3">
                  <button
                    type="button"
                    className="min-h-control text-left font-medium text-accent hover:underline"
                    onClick={() => onSelect({ xMm: r.point.xMm, yMm: r.point.yMm })}
                  >
                    {wires.get(r.point.arameId)} · {floors.get(r.point.pavimentoId)}
                    {pms.size > 1 && ` · ${pms.get(r.point.base)}`}
                  </button>
                </td>
                <td className="hidden whitespace-nowrap py-1 pr-3 text-right tabular-nums sm:table-cell">
                  {valueText(r, 'raw')}
                </td>
                <td className="whitespace-nowrap py-1 text-right tabular-nums">
                  {valueText(r, 'total')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const RELIEF_TEXT = { protrusion: 'à frente da', recess: 'atrás da', flush: 'sobre a' } as const;

/** Leitura do arame no ponto crítico: medida, saliência ou reentrância e a medida depois do corte. */
function WireReading({ d, startMm }: { d: Decision; startMm: number }) {
  const m = d.criticalPoint?.point.medidaMm;
  if (m === undefined || !d.critical) return null;
  const dev = reliefDeviationMm(m, startMm);
  const cut = d.critical.cortesMm;
  return (
    <div className="space-y-1 text-sm">
      <p>
        Medida do arame ao substrato: <b>{formatMmOne(m)}</b>
        {dev === 0 ? (
          <>, na referência de {formatMmOne(startMm)}.</>
        ) : (
          <>
            , {formatMmOne(Math.abs(dev))} {RELIEF_TEXT[reliefKind(m, startMm)]} referência de{' '}
            {formatMmOne(startMm)} (distância do arame guia à referência).
          </>
        )}
      </p>
      {cut > 0 && (
        <p>
          Depois do corte de {formatMmOne(cut)}: <b>{formatMmOne(distanceAfterCutMm(m, cut))}</b> do
          arame.
        </p>
      )}
    </div>
  );
}

/** Ponto crítico: escolha, corte, espessura mínima e o Δ que daí resulta (ADR 0017 e 0022). */
export function CriticalCard({
  d,
  minLayerMm,
  startMm,
  hasSelection,
}: {
  d: Decision;
  minLayerMm: number;
  /** Valor de partida `d₀`: distância do arame guia à referência (cabeça ou base da fachada). */
  startMm: number;
  hasSelection: boolean;
}) {
  const point = d.criticalPoint;
  const res = d.result;
  const set = (patch: Partial<{ cut: string; eMin: string }>) =>
    d.draft && d.setDraft({ ...d.draft, ...patch });
  return (
    <Card className="space-y-3">
      <h2>Ponto crítico</h2>
      <p className="text-sm ui-muted">
        Escolha o ponto mais saliente, decida o corte nele e a espessura mínima que quer ali: o
        ajuste da fachada inteira sai disso (Δ = espessura mínima − espessura no ponto − corte).
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={d.useProminent}>
          Usar o mais saliente
        </Button>
        <Button variant="secondary" disabled={!hasSelection} onClick={d.useSelected}>
          Usar o ponto selecionado
        </Button>
        <Button variant="secondary" disabled={!d.draft} onClick={() => d.setDraft(null)}>
          Remover
        </Button>
      </div>
      {d.draft && !point && (
        <p className="text-sm text-attention">Ponto removido: escolha outro ponto medido.</p>
      )}
      {point && d.draft && (
        <>
          <WireReading d={d} startMm={startMm} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Corte no ponto (mm)">
              <Input
                inputMode="decimal"
                value={d.draft.cut}
                onChange={(e) => set({ cut: e.target.value })}
              />
            </Field>
            <Field
              label="Espessura mínima (mm)"
              hint={`Sugestão: o mínimo da camada do perfil, ${formatMmOne(minLayerMm)}`}
            >
              <Input
                inputMode="decimal"
                value={d.draft.eMin}
                onChange={(e) => set({ eMin: e.target.value })}
              />
            </Field>
          </div>
          {res?.ok ? (
            <div className="space-y-2">
              <p className="text-sm">
                Δ = {formatMmOne(parseDecimal(d.draft.eMin) ?? 0)} (espessura mínima) −{' '}
                {formatMmOne(point.point.tMm)} (espessura do ponto no levantamento) −{' '}
                {formatMmOne(parseDecimal(d.draft.cut) ?? 0)} (corte) ={' '}
                <b>{formatMmOne(res.deltaMm)}</b>
              </p>
              <p className="text-sm">
                Acabamento a <b>{formatMmOne(finishDistanceMm(startMm, res.deltaMm))}</b> do arame
                guia ({formatMmOne(startMm)} − Δ).
              </p>
              <Button
                disabled={res.deltaMm === d.delta}
                onClick={() => {
                  d.setDelta(res.deltaMm);
                  d.bumpReload();
                }}
              >
                Aplicar Δ à fachada
              </Button>
            </div>
          ) : (
            <ErrorText>{res && !res.ok ? res.erro : ''}</ErrorText>
          )}
          {d.check?.diverges && (
            <p className="text-sm text-attention">
              A classificação segue o perfil: o corte quantificado no ponto é{' '}
              {formatMmOne(d.check.quantifiedCutMm)}, diferente do decidido.
            </p>
          )}
          {d.check?.belowProfileMin && (
            <p className="text-sm text-attention">
              A espessura mínima está abaixo do mínimo da camada do perfil.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
