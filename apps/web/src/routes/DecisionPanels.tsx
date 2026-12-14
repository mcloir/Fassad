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
import {
  Button,
  Card,
  CardTitle,
  Check,
  ErrorText,
  Field,
  Input,
  Segmented,
  Select,
} from '../ui/kit';
import { formatMmOne, parseDecimal } from '../ui/format';
import type { MapPoint } from './MapCanvas';
import { VALUE_MODES, valueText } from './MapMarkers';
import { pointLabel } from './MapHover';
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

/** Espessura mínima no ponto crítico, em campo próprio: é dela que sai o plano de acabamento (ADR 0028). */
export function MinThicknessField({ d, minLayerMm }: { d: Decision; minLayerMm: number }) {
  const res = d.result;
  return (
    <div className="space-y-1">
      <Field
        label="Espessura mínima (mm)"
        hint={`Sugestão: ${formatMmOne(minLayerMm)} (mínimo do perfil)`}
      >
        <Input
          inputMode="decimal"
          disabled={!d.draft}
          value={d.draft?.eMin ?? ''}
          onChange={(e) => d.setEMin(e.target.value)}
        />
      </Field>
      {d.draft && res && !res.ok && <ErrorText>{res.erro}</ErrorText>}
      {!d.draft && (
        <p className="text-xs ui-muted">
          Escolha um ponto crítico para definir a espessura mínima.
        </p>
      )}
      {d.belowProfileMin && (
        <p className="text-sm text-attention">
          A espessura mínima está abaixo do mínimo da camada do perfil.
        </p>
      )}
    </div>
  );
}

/** Explicação do cartão de pontos (balão «?»). */
function PointsHelp() {
  return (
    <>
      <p>{GLYPH_NOTE}</p>
      <p>Espessura mínima: vale no ponto crítico, e a fachada toda se recalcula a partir dela.</p>
      <p>
        Ímã: atrai o cursor a {SNAP_RADIUS_PX} px do ponto; segure Alt para soltar. Com o ímã
        ligado, as setas saltam de ponto em ponto.
      </p>
    </>
  );
}

/** Marcadores, valor exibido, ímã e a tabela de todos os pontos (alternativa acessível ao mapa). */
export function PointsCard({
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
  const [all, setAll] = useState(false);
  const sorted = [...d.points].sort((a, b) => a.plannedMm - b.plannedMm);
  const highlighted = (r: DecisionPoint) =>
    r.critical || r.extreme !== null || r.key === selectedKey;
  const rows = all ? sorted : sorted.filter(highlighted);
  return (
    <Card className="space-y-2 p-3">
      <CardTitle help={<PointsHelp />}>Pontos medidos</CardTitle>
      <div className="max-w-full overflow-x-auto">
        <Segmented
          label="Valor mostrado nos pontos"
          value={d.valueMode}
          onChange={d.setValueMode}
          options={VALUE_MODES}
        />
      </div>
      <div className="flex flex-wrap gap-x-4">
        <Check label="Mostrar as unidades (mm)" checked={d.showUnits} onChange={d.setShowUnits} />
        <Check
          label="Mostrar todos os valores (não só os destacados)"
          checked={d.showAll}
          onChange={d.setShowAll}
        />
      </div>
      <MinThicknessField d={d} minLayerMm={minLayerMm} />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={d.magnet ? 'primary' : 'secondary'}
          aria-pressed={d.magnet}
          onClick={() => d.setMagnet(!d.magnet)}
        >
          Ímã {d.magnet ? 'ligado' : 'desligado'}
        </Button>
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
                    {pointLabel(facade, r)}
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
  if (!d.criticalPoint || !d.critical) return null;
  const cut = d.critical.cortesMm;
  const m = d.criticalPoint.point.medidaMm - cut;
  const dev = reliefDeviationMm(m, startMm);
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

/** Ponto crítico: escolha do ponto; o corte e a espessura mínima têm seus próprios campos (ADR 0017, 0022 e 0028). */
export function CriticalCard({
  d,
  startMm,
  hasSelection,
}: {
  d: Decision;
  startMm: number;
  hasSelection: boolean;
}) {
  const point = d.criticalPoint;
  const res = d.result;
  const cut = d.critical?.cortesMm ?? 0;
  return (
    <Card className="space-y-2 p-3">
      <CardTitle
        help={
          <p>
            Escolha o ponto mais saliente. O corte dele se decide em «Corte no ponto», como em
            qualquer ponto, e a espessura mínima no campo próprio: a fachada inteira se recalcula a
            cada mudança (Δ = espessura mínima − espessura no ponto − corte).
          </p>
        }
      >
        Ponto crítico
      </CardTitle>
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
          {res?.ok && (
            <div className="space-y-1">
              <p className="text-sm">
                Δ = {formatMmOne(parseDecimal(d.draft.eMin) ?? 0)} (espessura mínima) −{' '}
                {formatMmOne(point.point.tMm - cut)} (espessura do ponto no levantamento) −{' '}
                {formatMmOne(cut)} (corte) = <b>{formatMmOne(res.deltaMm)}</b>
              </p>
              <p className="text-sm">
                Acabamento a <b>{formatMmOne(finishDistanceMm(startMm, res.deltaMm))}</b> do arame
                guia ({formatMmOne(startMm)} − Δ).
              </p>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
