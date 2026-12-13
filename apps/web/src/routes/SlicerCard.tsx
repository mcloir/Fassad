import { useState } from 'react';
import { clampSlice, sliceRange, type FacadeQuantities, type ThicknessStats } from '@fassad/core';
import { Button, Card, ErrorText, Field, Input } from '../ui/kit';
import { CLASS_LABEL } from '../ui/classes';
import { decimalToField, formatMm, formatMmOne, parseDecimal } from '../ui/format';
import { formatM2, formatM3 } from '../ui/units';

export interface SliceView {
  q: FacadeQuantities;
  stats: ThicknessStats;
}

const signed = (v: number, unit: (n: number) => string) =>
  v === 0 ? '—' : `${v > 0 ? '+' : '−'}${unit(Math.abs(v))}`;

function rowsOf(base: SliceView, now: SliceView): Array<[string, string, string, string]> {
  const area = (k: 'cutM2' | 'singleM2' | 'meshM2' | 'outM2', label: string) =>
    [
      label,
      formatM2(base.q[k]),
      formatM2(now.q[k]),
      signed(Math.round((now.q[k] - base.q[k]) * 100) / 100, formatM2),
    ] as [string, string, string, string];
  const mean = (v: SliceView) =>
    v.stats.meanMm === null ? 'sem dado' : formatMmOne(v.stats.meanMm);
  const dMean =
    base.stats.meanMm === null || now.stats.meanMm === null
      ? '—'
      : signed(Math.round((now.stats.meanMm - base.stats.meanMm) * 10) / 10, formatMmOne);
  return [
    ['Espessura média', mean(base), mean(now), dMean],
    area('cutM2', CLASS_LABEL.cut),
    area('singleM2', CLASS_LABEL['single-layer']),
    area('meshM2', CLASS_LABEL['layers-with-mesh']),
    area('outM2', CLASS_LABEL['out-of-range']),
    [
      'Argamassa',
      formatM3(base.q.mortarM3),
      formatM3(now.q.mortarM3),
      signed(Math.round((now.q.mortarM3 - base.q.mortarM3) * 1000) / 1000, formatM3),
    ],
  ];
}

/**
 * Ajuste de espessura em tempo real: soma um Δ a todas as medidas e mostra o efeito no mapa, nas
 * classes (corte, camada única, tela) e na argamassa, sem criar cenário. O intervalo vem do perfil.
 */
export function SlicerCard({
  deltaMm,
  maxTotalMm,
  onChange,
  base,
  now,
}: {
  deltaMm: number;
  maxTotalMm: number;
  onChange: (mm: number) => void;
  base: SliceView;
  now: SliceView;
}) {
  const [lo, hi] = sliceRange(maxTotalMm);
  const [text, setText] = useState(decimalToField(deltaMm));
  const parsed = parseDecimal(text);
  const invalid = text.trim() !== '' && parsed === null;
  const set = (mm: number) => {
    const v = clampSlice(mm, maxTotalMm);
    setText(decimalToField(v));
    onChange(v);
  };
  return (
    <Card className="space-y-3">
      <h2>Ajuste de espessura</h2>
      <p className="text-sm ui-muted">
        Some ou tire revestimento de toda a fachada e veja o efeito agora. O mapa e as áreas abaixo
        refletem o ajuste; nada é gravado no projeto.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1">
          <Field label="Ajuste (mm)">
            <input
              type="range"
              className="w-full accent-accent"
              min={lo}
              max={hi}
              step={0.5}
              value={deltaMm}
              aria-label="Ajuste de espessura em milímetros"
              onChange={(e) => set(Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="w-32">
          <Field label="Valor (mm)">
            <Input
              inputMode="decimal"
              value={text}
              aria-invalid={invalid}
              onChange={(e) => {
                setText(e.target.value);
                const v = parseDecimal(e.target.value);
                if (v !== null) onChange(clampSlice(v, maxTotalMm));
              }}
              onBlur={() => setText(decimalToField(deltaMm))}
            />
          </Field>
        </div>
        <Button variant="secondary" disabled={deltaMm === 0} onClick={() => set(0)}>
          Zerar
        </Button>
      </div>
      <p className="text-xs ui-muted">
        De {formatMm(lo).replace('-', '−')} a {formatMm(hi)} (o total máximo do perfil). Valor acima
        disso é limitado.
      </p>
      <ErrorText>{invalid ? 'Digite um número, por exemplo 2,5.' : ''}</ErrorText>
      <div className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="text-left ui-muted">
              <th className="py-1 pr-2 font-medium sm:pr-3">Item</th>
              <th className="whitespace-nowrap py-1 pr-2 text-right sm:pr-3 font-medium">
                Levantamento
              </th>
              <th className="whitespace-nowrap py-1 pr-2 text-right sm:pr-3 font-medium">
                Com ajuste
              </th>
              <th className="whitespace-nowrap py-1 text-right font-medium">Diferença</th>
            </tr>
          </thead>
          <tbody>
            {rowsOf(base, now).map(([name, a, b, d]) => (
              <tr key={name} className="border-t border-line">
                <td className="py-1 pr-2 sm:pr-3">{name}</td>
                <td className="whitespace-nowrap py-1 pr-2 text-right sm:pr-3 tabular-nums">{a}</td>
                <td className="whitespace-nowrap py-1 pr-2 text-right sm:pr-3 tabular-nums">{b}</td>
                <td className="whitespace-nowrap py-1 text-right tabular-nums">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
