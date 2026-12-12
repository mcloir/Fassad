import { useState } from 'react';
import { classifyThickness, thicknessMm, type ThicknessClass } from '@fassad/core';
import { Card, Empty, ErrorText, Field, Input, PageHeader, Segmented, Select } from './ui/kit';
import { formatMm, parseDecimal } from './ui/format';
import { useTheme } from './state/theme';
import { THEME_IDS, type ThemeId, type ThemeMode } from './ui/theme';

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

const MODES: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: 'auto', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

// Nomes dos esquemas de cores (os ids do tema não têm acento).
const THEME_LABEL: Partial<Record<ThemeId, string>> = {
  mare: 'Maré',
  cafe: 'Café',
  primarias: 'Primárias',
  indigo: 'Índigo',
};
const themeLabel = (id: ThemeId) => THEME_LABEL[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

/** Parâmetros de EXEMPLO (README); o usuário confere e ajusta conforme a norma e o projeto. */
const EXAMPLE_PARAMS = { start: '150', min: '20', maxLayer: '50', maxTotal: '80' };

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

  let result: { thickness: number; kind: ThicknessClass } | null = null;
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
        };
      } catch {
        error = 'Os limites precisam respeitar: 0 < mínimo ≤ máximo da camada ≤ máximo total.';
      }
    }
  }

  return (
    <Card className="space-y-3">
      <h2>Espessura em um ponto</h2>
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
          <p className="text-xs text-slate-500 dark:text-slate-400">{CLASS_HINT[result.kind]}</p>
        </div>
      ) : (
        !error && <Empty>Informe a medida em campo para ver a espessura e a classificação.</Empty>
      )}
    </Card>
  );
}

function AppearanceCard() {
  const theme = useTheme((s) => s.theme);
  const mode = useTheme((s) => s.mode);
  const set = useTheme((s) => s.set);
  return (
    <Card className="space-y-3">
      <h2>Aparência</h2>
      <Field label="Esquema de cores">
        <Select value={theme} onChange={(e) => set({ theme: e.target.value as ThemeId })}>
          {THEME_IDS.map((id) => (
            <option key={id} value={id}>
              {themeLabel(id)}
            </option>
          ))}
        </Select>
      </Field>
      <Segmented label="Modo" value={mode} options={MODES} onChange={(m) => set({ mode: m })} />
    </Card>
  );
}

export function App() {
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <PageHeader title="Mapeamento de fachada" />
      <ThicknessCard />
      <AppearanceCard />
    </main>
  );
}
