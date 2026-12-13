import { useRef, useState, type PointerEvent } from 'react';
import { drawingBounds, type Drawing, type DrawingRegion } from '@fassad/core';
import { Button, Card, Field, Select } from '../ui/kit';
import { formatCount } from '../ui/units';

export type RegionRect = Omit<DrawingRegion, 'count'>;

/** Separações aceitas, como fração do maior lado do desenho. */
export const GAP_OPTIONS = [
  { value: 0.003, label: 'Pequena (separa fachadas coladas)' },
  { value: 0.007, label: 'Média' },
  { value: 0.015, label: 'Grande (padrão)' },
  { value: 0.03, label: 'Muito grande' },
] as const;

/** Teto de formas desenhadas no esboço: é só para escolher, não para conferir. */
const MAX_DRAWN = 6000;

const num = (n: number) => (Math.round(n * 100) / 100).toString();

function pathOf(d: Drawing): string {
  const step = Math.max(1, Math.ceil(d.shapes.length / MAX_DRAWN));
  const parts: string[] = [];
  for (let i = 0; i < d.shapes.length; i += step) {
    const s = d.shapes[i]!;
    const pts = s.points.map((p) => `${num(p.x)} ${num(-p.y)}`);
    parts.push(`M${pts.join('L')}${s.closed ? 'Z' : ''}`);
  }
  return parts.join('');
}

const rectOf = (r: RegionRect) => ({
  x: r.xMin,
  y: -r.yMax,
  width: r.xMax - r.xMin,
  height: r.yMax - r.yMin,
});

/** Contornos sobre o esboço: as regiões sugeridas (tracejadas) e a marcação atual. */
function Outlines({
  regions,
  selected,
}: {
  regions: DrawingRegion[];
  selected: RegionRect | null;
}) {
  return (
    <>
      {regions.length > 1 &&
        regions.map((r) => (
          <rect
            key={`${r.xMin}-${r.yMin}`}
            {...rectOf(r)}
            fill="none"
            className="stroke-slate-400"
            strokeWidth={1}
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      {selected && (
        <rect
          {...rectOf(selected)}
          className="fill-accent/15 stroke-accent"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </>
  );
}

/** Esboço do desenho inteiro: arraste para marcar uma fachada, ou toque numa região sugerida. */
function Overview({
  drawing,
  regions,
  selected,
  onSelect,
}: {
  drawing: Drawing;
  regions: DrawingRegion[];
  selected: RegionRect | null;
  onSelect: (r: RegionRect | null) => void;
}) {
  const box = drawingBounds(drawing.shapes);
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; now: { x: number; y: number } } | null>(
    null,
  );
  if (!box) return null;
  const w = box.xMax - box.xMin || 1;
  const h = box.yMax - box.yMin || 1;
  const at = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return {
      x: box.xMin + ((e.clientX - r.left) / r.width) * w,
      y: box.yMax - ((e.clientY - r.top) / r.height) * h,
    };
  };
  const live = drag && {
    xMin: Math.min(drag.x, drag.now.x),
    xMax: Math.max(drag.x, drag.now.x),
    yMin: Math.min(drag.y, drag.now.y),
    yMax: Math.max(drag.y, drag.now.y),
  };
  const shown = live ?? selected;
  const end = (e: PointerEvent) => {
    if (!drag) return;
    const p = at(e);
    setDrag(null);
    const moved = Math.abs(p.x - drag.x) > w / 200 && Math.abs(p.y - drag.y) > h / 200;
    if (moved) {
      onSelect({
        xMin: Math.min(drag.x, p.x),
        xMax: Math.max(drag.x, p.x),
        yMin: Math.min(drag.y, p.y),
        yMax: Math.max(drag.y, p.y),
      });
    }
  };
  return (
    <svg
      ref={svg}
      role="img"
      aria-label="Esboço do desenho inteiro. Arraste para marcar uma fachada."
      viewBox={`${box.xMin} ${-box.yMax} ${w} ${h}`}
      preserveAspectRatio="none"
      style={{ aspectRatio: `${w} / ${h}`, maxHeight: '22rem', touchAction: 'none' }}
      className="w-full cursor-crosshair rounded-lg border border-line bg-canvas"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = at(e);
        setDrag({ ...p, now: p });
      }}
      onPointerMove={(e) => drag && setDrag({ ...drag, now: at(e) })}
      onPointerUp={end}
      onPointerCancel={() => setDrag(null)}
    >
      <path
        d={pathOf(drawing)}
        fill="none"
        className="stroke-slate-500"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      <Outlines regions={regions} selected={shown} />
    </svg>
  );
}

/** Escolha da fachada dentro de um desenho com várias (ADR 0025). */
export function RegionCard(props: {
  drawing: Drawing;
  regions: DrawingRegion[];
  selected: RegionRect | null;
  gap: number;
  onGap: (v: number) => void;
  onSelect: (r: RegionRect | null) => void;
}) {
  const { regions, selected } = props;
  return (
    <Card className="space-y-3">
      <h2>Qual fachada importar?</h2>
      <p className="text-sm">
        Este desenho tem mais de uma fachada. Arraste sobre o esboço para marcar a que você quer, ou
        escolha uma das regiões sugeridas. Só o que estiver dentro da marcação é importado.
      </p>
      <Overview {...props} />
      <div className="flex flex-wrap items-center gap-2">
        {regions.map((r, i) => (
          <Button
            key={`${r.xMin}-${r.yMin}`}
            variant="secondary"
            onClick={() =>
              props.onSelect({ xMin: r.xMin, yMin: r.yMin, xMax: r.xMax, yMax: r.yMax })
            }
          >
            Região {i + 1} · {formatCount(r.count)} formas · {num(r.xMax - r.xMin)} ×{' '}
            {num(r.yMax - r.yMin)}
          </Button>
        ))}
        <Button variant="secondary" disabled={!selected} onClick={() => props.onSelect(null)}>
          Limpar marcação
        </Button>
      </div>
      <p className="text-xs ui-muted">Medidas das regiões em unidades do desenho.</p>
      <Field
        label="Vazio mínimo entre fachadas"
        hint="Se duas fachadas vieram juntas numa região, use uma separação menor."
      >
        <Select value={props.gap} onChange={(e) => props.onGap(Number(e.target.value))}>
          {GAP_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
    </Card>
  );
}
