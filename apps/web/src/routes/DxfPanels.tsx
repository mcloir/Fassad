import { useMemo } from 'react';
import {
  drawingBounds,
  LIMITS,
  DRAWING_ELEMENTS,
  DRAWING_UNITS,
  type Drawing,
  type DrawingElement,
  type DrawingUnit,
  type LayerAssignment,
  type LayerSummary,
  type LayoutOk,
  type LayoutImpact,
} from '@fassad/core';
import { Button, Card, ErrorText, Field, Input, Select } from '../ui/kit';
import { FacadeSketch } from '../ui/FacadeSketch';
import { formatM, plural } from '../ui/units';

export const ELEMENT_LABEL: Record<DrawingElement, string> = {
  contorno: 'Contorno da fachada',
  pavimentos: 'Linhas de piso (pavimentos)',
  vaos: 'Vãos (esquadrias)',
  juntas: 'Juntas verticais',
  tela: 'Zonas de tela de projeto',
};

/** Teto de formas por miniatura: é só para reconhecer a camada, como no CAD. */
const MAX_THUMB_SHAPES = 800;

interface LayerView {
  path: string;
  closed: number;
}

/** Traço (e quantas formas são fechadas) de cada camada do desenho. */
function layerViews(d: Drawing): Map<string, LayerView> {
  const out = new Map<string, LayerView & { n: number }>();
  for (const s of d.shapes) {
    const v = out.get(s.layer) ?? { path: '', closed: 0, n: 0 };
    if (s.closed) v.closed++;
    if (v.n++ < MAX_THUMB_SHAPES) {
      const pts = s.points.map(
        (p) => `${Math.round(p.x * 100) / 100} ${Math.round(-p.y * 100) / 100}`,
      );
      v.path += `M${pts.join('L')}${s.closed ? 'Z' : ''}`;
    }
    out.set(s.layer, v);
  }
  return out;
}

/** Miniatura da camada na mesma moldura do desenho inteiro, para reconhecê-la como no CAD. */
function LayerThumb({
  path,
  box,
}: {
  path: string;
  box: NonNullable<ReturnType<typeof drawingBounds>>;
}) {
  const w = box.xMax - box.xMin || 1;
  const h = box.yMax - box.yMin || 1;
  return (
    <svg
      aria-hidden
      viewBox={`${box.xMin} ${-box.yMax} ${w} ${h}`}
      className="h-14 w-24 rounded border border-line bg-canvas"
    >
      <path
        d={path}
        fill="none"
        className="stroke-slate-500"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Camadas do arquivo: cada uma vai para um elemento da fachada ou fica de fora. */
export function LayerTable({
  layers,
  mapping,
  onChange,
  drawing,
}: {
  layers: LayerSummary[];
  mapping: LayerAssignment;
  onChange: (layer: string, element: DrawingElement | '') => void;
  /** Se dado, cada camada ganha uma miniatura e a contagem de formas fechadas. */
  drawing?: Drawing;
}) {
  const views = useMemo(() => (drawing ? layerViews(drawing) : null), [drawing]);
  const box = useMemo(() => (drawing ? drawingBounds(drawing.shapes) : null), [drawing]);
  return (
    <Card className="space-y-2">
      <h2>Camadas do desenho</h2>
      <p className="text-xs ui-muted">
        Diga o que cada camada representa. O app sugere pelo nome; confira. Camadas marcadas
        &quot;Ignorar&quot; não entram.
      </p>
      <ul className="divide-y divide-line">
        {layers.map((l) => (
          <li
            key={l.name}
            className="grid gap-1 py-2 sm:grid-cols-[auto_minmax(0,1fr)_auto_15rem] sm:items-center sm:gap-3"
          >
            {views && box ? (
              <LayerThumb path={views.get(l.name)?.path ?? ''} box={box} />
            ) : (
              <span className="hidden sm:block" />
            )}
            <span className="break-all text-sm font-medium">{l.name}</span>
            <span className="text-xs ui-muted">
              {plural(l.shapes, 'forma', 'formas')}
              {views && ` · ${plural(views.get(l.name)?.closed ?? 0, 'fechada', 'fechadas')}`}
            </span>
            <Select
              aria-label={`Elemento da camada ${l.name}`}
              className="w-full"
              value={mapping.get(l.name) ?? ''}
              onChange={(e) => onChange(l.name, e.target.value as DrawingElement | '')}
            >
              <option value="">Ignorar</option>
              {DRAWING_ELEMENTS.map((el) => (
                <option key={el} value={el}>
                  {ELEMENT_LABEL[el]}
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const UNIT_LABEL: Record<DrawingUnit, string> = {
  mm: 'Milímetros (mm)',
  cm: 'Centímetros (cm)',
  m: 'Metros (m)',
};

/** Unidade do desenho e origem (base da torre): o usuário confirma os dois. */
export function ScaleCard({
  unit,
  suggested,
  originX,
  originY,
  onUnit,
  onOriginX,
  onOriginY,
}: {
  unit: DrawingUnit | null;
  suggested: DrawingUnit | null;
  originX: string;
  originY: string;
  onUnit: (u: DrawingUnit | null) => void;
  onOriginX: (v: string) => void;
  onOriginY: (v: string) => void;
}) {
  return (
    <Card className="space-y-3">
      <h2>Unidade e origem</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Unidade do desenho"
          hint={
            suggested
              ? `O arquivo declara ${suggested}. Confira.`
              : 'O arquivo não declara a unidade: escolha.'
          }
        >
          <Select
            value={unit ?? ''}
            onChange={(e) => onUnit((e.target.value || null) as DrawingUnit | null)}
          >
            <option value="">Escolha a unidade</option>
            {DRAWING_UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABEL[u]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Origem x (na unidade do desenho)" hint="Vazio: borda esquerda do contorno.">
          <Input inputMode="decimal" value={originX} onChange={(e) => onOriginX(e.target.value)} />
        </Field>
        <Field
          label="Origem y (na unidade do desenho)"
          hint="Vazio: base do contorno. É a base da torre, de onde se conta o valor de partida."
        >
          <Input inputMode="decimal" value={originY} onChange={(e) => onOriginY(e.target.value)} />
        </Field>
      </div>
    </Card>
  );
}

/** O que o desenho virou: números, esboço, avisos e o que a aplicação perde. */
export function LayoutPreview({ layout, impact }: { layout: LayoutOk; impact: LayoutImpact }) {
  const r = layout.report;
  return (
    <Card className="space-y-3">
      <h2>Como a fachada vai ficar</h2>
      <p className="text-sm">
        {formatM(layout.larguraMm)} × {formatM(layout.alturaMm)} ·{' '}
        {plural(layout.pavimentos.length, 'pavimento', 'pavimentos')} ·{' '}
        {plural(r.vaos, 'vão', 'vãos')} · {plural(r.juntas, 'junta vertical', 'juntas verticais')} ·{' '}
        {plural(r.zonasTela, 'zona de tela', 'zonas de tela')}
      </p>
      <FacadeSketch
        larguraMm={layout.larguraMm}
        alturaMm={layout.alturaMm}
        pavimentos={layout.pavimentos}
        vaos={layout.vaos.map((v) => v.poligono)}
        zonasTela={layout.zonasTela.map((z) => z.poligono)}
        juntasMm={layout.juntasMm}
        arames={[]}
      />
      {layout.warnings.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-attention">
          {layout.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {describeLoss(impact) && (
        <p className="text-sm text-attention">
          Ao aplicar: {describeLoss(impact)} Pavimentos de mesma cota e altura são mantidos com as
          medidas.
        </p>
      )}
    </Card>
  );
}

/** Frase do que a aplicação perde ou substitui (vazia se nada). */
export function describeLoss(i: LayoutImpact): string {
  const parts: string[] = [];
  if (i.pavimentosRemovidos > 0)
    parts.push(`${i.pavimentosRemovidos} pavimento(s) atual(is) removido(s)`);
  if (i.pontosPerdidos > 0) parts.push(`${i.pontosPerdidos} medida(s) perdida(s)`);
  if (i.aramesRemovidos > 0) parts.push(`${i.aramesRemovidos} arame(s) removido(s)`);
  if (i.vaosSubstituidos > 0) parts.push(`${i.vaosSubstituidos} vão(s) substituído(s)`);
  if (i.zonasSubstituidas > 0) parts.push(`${i.zonasSubstituidas} zona(s) de tela substituída(s)`);
  if (i.juntasSubstituidas > 0) parts.push(`${i.juntasSubstituidas} junta(s) substituída(s)`);
  return parts.length ? `Serão afetados: ${parts.join(', ')}.` : '';
}

/** Fecha a importação: nome da fachada nova (se for o caso), erro de gravação e o botão de aplicar. */
export function ApplyCard(props: {
  isNew: boolean;
  nome: string;
  onNome: (v: string) => void;
  error: string;
  canApply: boolean;
  onApply: () => void;
}) {
  return (
    <Card className="space-y-3">
      {props.isNew && (
        <Field label="Nome da nova fachada">
          <Input
            value={props.nome}
            maxLength={LIMITS.nome}
            onChange={(e) => props.onNome(e.target.value)}
          />
        </Field>
      )}
      <ErrorText>{props.error}</ErrorText>
      <div>
        <Button disabled={!props.canApply} onClick={props.onApply}>
          {props.isNew ? 'Criar fachada' : 'Aplicar à fachada'}
        </Button>
      </div>
    </Card>
  );
}
