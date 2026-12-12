import { useState } from 'react';
import {
  classifyThickness,
  cutDepthMm,
  exampleProfile,
  thicknessMm,
  thicknessParamsOf,
  type ThicknessClass,
} from '@fassad/core';
import { Card, Empty, ErrorText, Field, Input, PageHeader } from '../ui/kit';
import { formatMm, parseDecimal } from '../ui/format';

const CLASS_LABEL: Record<ThicknessClass, string> = {
  cut: 'Corte',
  'single-layer': 'Camada única',
  'layers-with-mesh': 'Camadas com tela de reforço',
  'out-of-range': 'Fora do admissível',
};

const CLASS_HINT: Record<ThicknessClass, string> = {
  cut: 'Espessura abaixo do mínimo: cortar ou desbastar a base, ou rever o plano de acabamento.',
  'single-layer': 'Dentro do admissível para uma camada, sem tela (salvo zona de projeto).',
  'layers-with-mesh': 'Duas camadas, com tela de reforço no trecho.',
  'out-of-range': 'Acima do máximo total: exige decisão do projetista.',
};

/** Parâmetros de EXEMPLO, do perfil de exemplo do `core`; o usuário confere e ajusta. */
const EXAMPLE = exampleProfile();
const EXAMPLE_LIMITS = thicknessParamsOf(EXAMPLE);
const EXAMPLE_PARAMS = {
  start: String(EXAMPLE.partida.padraoMm),
  min: String(EXAMPLE_LIMITS.minLayerMm),
  maxLayer: String(EXAMPLE_LIMITS.maxLayerMm),
  maxTotal: String(EXAMPLE_LIMITS.maxTotalMm),
};

function ThicknessCard() {
  const [measured, setMeasured] = useState('');
  const [fields, setFields] = useState(EXAMPLE_PARAMS);
  const set = (key: keyof typeof EXAMPLE_PARAMS) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  const m = parseDecimal(measured);
  const start = parseDecimal(fields.start);
  const params = {
    minLayerMm: parseDecimal(fields.min),
    maxLayerMm: parseDecimal(fields.maxLayer),
    maxTotalMm: parseDecimal(fields.maxTotal),
  };

  let result: { thickness: number; kind: ThicknessClass; cut: number } | null = null;
  let error = '';
  if (m !== null && start !== null) {
    const { minLayerMm: a, maxLayerMm: b, maxTotalMm: c } = params;
    if (a === null || b === null || c === null) {
      error = 'Preencha os três limites com números.';
    } else {
      try {
        const thickness = thicknessMm(m, start);
        result = {
          thickness,
          kind: classifyThickness(thickness, { minLayerMm: a, maxLayerMm: b, maxTotalMm: c }),
          cut: cutDepthMm(thickness, a),
        };
      } catch {
        error = 'Os limites precisam respeitar: 0 < mínimo ≤ máximo da camada ≤ máximo total.';
      }
    }
  }

  return (
    <Card className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Valor de partida (mm)"
          hint="Afastamento do arame de prumo em relação à face de projeto."
        >
          <Input inputMode="decimal" value={fields.start} onChange={set('start')} />
        </Field>
        <Field label="Medida em campo (mm)" hint="Distância do arame até a base neste ponto.">
          <Input
            inputMode="decimal"
            value={measured}
            onChange={(e) => setMeasured(e.target.value)}
          />
        </Field>
      </div>
      <p className="ui-eyebrow">Parâmetros de exemplo: confira a norma e o projeto</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Mínimo da camada (mm)">
          <Input inputMode="decimal" value={fields.min} onChange={set('min')} />
        </Field>
        <Field label="Máximo da camada (mm)">
          <Input inputMode="decimal" value={fields.maxLayer} onChange={set('maxLayer')} />
        </Field>
        <Field label="Máximo total (mm)">
          <Input inputMode="decimal" value={fields.maxTotal} onChange={set('maxTotal')} />
        </Field>
      </div>
      <ErrorText>{error}</ErrorText>
      {result ? (
        <div className="rounded-lg bg-slate-100 p-3 dark:bg-slate-800" aria-live="polite">
          <p className="text-2xl font-semibold tracking-tight tabular-nums">
            {formatMm(result.thickness)}
          </p>
          <p className="text-sm font-semibold">{CLASS_LABEL[result.kind]}</p>
          <p className="text-xs ui-muted">{CLASS_HINT[result.kind]}</p>
          {result.kind === 'cut' && (
            <p className="mt-1 text-xs">
              {result.thickness < 0 &&
                `Valor negativo: a base avança ${formatMm(-result.thickness)} além da face de acabamento. `}
              Para chegar ao mínimo de uma camada ({formatMm(params.minLayerMm ?? 0)}), remova{' '}
              {formatMm(result.cut)} da base neste ponto, ou desloque o plano de acabamento.
            </p>
          )}
        </div>
      ) : (
        !error && <Empty>Informe a medida em campo para ver a espessura e a classificação.</Empty>
      )}
    </Card>
  );
}

export function ThicknessPage() {
  return (
    <>
      <PageHeader title="Espessura em um ponto" />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Calculadora avulsa para conferir um ponto: não usa nem altera o perfil de nenhum projeto.
      </p>
      <ThicknessCard />
    </>
  );
}
