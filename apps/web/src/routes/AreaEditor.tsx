import { useId, useRef, useState, type PointerEvent } from 'react';
import { facadeHeightMm, type AreaType, type AutoArea, type Facade } from '@fassad/core';
import { formatM } from '../ui/units';

type Pt = { xMm: number; yMm: number };

/** Padrão de cada tipo de área: o traço e a hachura distinguem sem depender da cor. */
export const AREA_STYLE: Record<
  AreaType,
  { label: string; dash: string | undefined; hatch: boolean }
> = {
  corte: { label: 'Corte', dash: '10 6', hatch: true },
  cheia: { label: 'Cheia', dash: undefined, hatch: false },
  tela: { label: 'Tela', dash: '3 5', hatch: true },
};

const points = (poly: Pt[]) => poly.map((p) => `${p.xMm},${p.yMm}`).join(' ');

export interface AreaEditorProps {
  facade: Facade;
  auto: AutoArea[];
  selectedId: string | null;
  /** Polígono em desenho (vértices já clicados) ou null fora do modo de desenho. */
  drawing: Pt[] | null;
  onSelect: (id: string | null) => void;
  onAddPoint: (p: Pt) => void;
  onMoveVertex: (areaId: string, index: number, p: Pt) => void;
  onAccept: (auto: AutoArea) => void;
}

interface Drag {
  id: string;
  index: number;
  at: Pt;
}

type Shown = (id: string, poly: Pt[]) => Pt[];

function AreaShapes({
  areas,
  selectedId,
  drawing,
  hatch,
  shown,
  local,
  onSelect,
  onAddPoint,
}: {
  areas: Facade['areas'];
  selectedId: string | null;
  drawing: boolean;
  hatch: string;
  shown: Shown;
  local: (e: PointerEvent) => Pt | null;
  onSelect: (id: string | null) => void;
  onAddPoint: (p: Pt) => void;
}) {
  return (
    <>
      {areas.map((a) => {
        const st = AREA_STYLE[a.tipo];
        const sel = a.id === selectedId;
        return (
          <polygon
            key={a.id}
            points={points(shown(a.id, a.poligono))}
            fill={st.hatch ? `url(#${hatch})` : 'none'}
            className={sel ? 'stroke-accent' : 'stroke-slate-700 dark:stroke-slate-200'}
            strokeWidth={sel ? 3 : 1.5}
            strokeDasharray={st.dash}
            vectorEffect="non-scaling-stroke"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!drawing) return onSelect(a.id);
              const p = local(e);
              if (p) onAddPoint(p);
            }}
          >
            <title>{`${a.nome} (${st.label})`}</title>
          </polygon>
        );
      })}
    </>
  );
}

function VertexHandles({
  areas,
  selectedId,
  r,
  shown,
  onGrab,
}: {
  areas: Facade['areas'];
  selectedId: string | null;
  r: number;
  shown: Shown;
  onGrab: (d: Drag) => void;
}) {
  return (
    <>
      {areas
        .filter((a) => a.id === selectedId && !a.travado)
        .flatMap((a) =>
          shown(a.id, a.poligono).map((p, i) => (
            <circle
              key={`${a.id}${i}`}
              cx={p.xMm}
              cy={p.yMm}
              r={r}
              className="fill-accent stroke-surface"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              cursor="grab"
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget as SVGCircleElement).setPointerCapture?.(e.pointerId);
                onGrab({ id: a.id, index: i, at: p });
              }}
            >
              <title>{`Vértice ${i + 1}: arraste`}</title>
            </circle>
          )),
        )}
    </>
  );
}

function Backdrop({
  facade,
  auto,
  onBackground,
  onAccept,
}: {
  facade: Facade;
  auto: AutoArea[];
  onBackground: (e: PointerEvent) => void;
  onAccept: (a: AutoArea) => void;
}) {
  return (
    <>
      <rect
        width={facade.larguraMm}
        height={facadeHeightMm(facade)}
        className="fill-surface stroke-slate-700 dark:stroke-slate-200"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        onPointerDown={onBackground}
      />
      {facade.pavimentos.slice(1).map((p) => (
        <line
          key={p.id}
          x1={0}
          x2={facade.larguraMm}
          y1={p.cotaMm}
          y2={p.cotaMm}
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      ))}
      {facade.vaos.map((v) => (
        <polygon
          key={v.id}
          points={points(v.poligono)}
          className="fill-slate-300 stroke-slate-500 dark:fill-slate-700"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      ))}
      {auto.map((a, i) => (
        <polygon
          key={`auto${i}`}
          points={points(a.poligono)}
          fill="none"
          className="stroke-slate-500 dark:stroke-slate-400"
          strokeWidth={1}
          strokeDasharray="2 4"
          vectorEffect="non-scaling-stroke"
          onClick={() => onAccept(a)}
        >
          <title>{`${AREA_STYLE[a.tipo].label} automática: clique para aceitar`}</title>
        </polygon>
      ))}
    </>
  );
}

function DrawingPath({ drawing, r }: { drawing: Pt[]; r: number }) {
  if (drawing.length === 0) return null;
  return (
    <>
      <polyline
        points={points(drawing)}
        fill="none"
        className="stroke-accent"
        strokeWidth={2}
        strokeDasharray="6 4"
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      {drawing.map((p, i) => (
        <circle key={i} cx={p.xMm} cy={p.yMm} r={r} className="fill-accent" pointerEvents="none" />
      ))}
    </>
  );
}

/** Desenho da fachada com as áreas: clique para criar vértices, arraste para mover, clique para selecionar. */
export function AreaEditor(props: AreaEditorProps) {
  const { facade: f, drawing } = props;
  const w = f.larguraMm;
  const h = facadeHeightMm(f);
  const group = useRef<SVGGElement>(null);
  const hatch = useId();
  const [drag, setDrag] = useState<Drag | null>(null);
  if (!(w > 0) || !(h > 0)) return null;
  const r = Math.max(w, h) / 90;
  const cell = Math.max(w, h) / 50;

  const local = (e: PointerEvent): Pt | null => {
    const m = group.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return {
      xMm: Math.round(Math.min(w, Math.max(0, p.x))),
      yMm: Math.round(Math.min(h, Math.max(0, p.y))),
    };
  };
  const shown = (id: string, poly: Pt[]) =>
    drag && drag.id === id ? poly.map((p, i) => (i === drag.index ? drag.at : p)) : poly;

  return (
    <svg
      role="application"
      aria-label={`Desenho da fachada de ${formatM(w)} por ${formatM(h)}. Clique para ${drawing ? 'marcar um vértice' : 'selecionar uma área'}.`}
      viewBox={`0 0 ${w} ${h}`}
      className="max-h-[32rem] w-full touch-none select-none text-slate-600 dark:text-slate-300"
      onPointerMove={(e) => {
        if (drag) {
          const p = local(e);
          if (p) setDrag({ ...drag, at: p });
        }
      }}
      onPointerUp={() => {
        if (drag) props.onMoveVertex(drag.id, drag.index, drag.at);
        setDrag(null);
      }}
      onPointerDown={(e) => {
        if (!drawing || e.target !== e.currentTarget) return;
        const p = local(e);
        if (p) props.onAddPoint(p);
      }}
    >
      <defs>
        <pattern id={hatch} width={cell} height={cell} patternUnits="userSpaceOnUse">
          <path d={`M0,${cell} L${cell},0`} stroke="currentColor" strokeWidth={cell / 8} />
        </pattern>
      </defs>
      <g ref={group} transform={`translate(0,${h}) scale(1,-1)`}>
        <Backdrop
          facade={f}
          auto={props.auto}
          onBackground={(e) => {
            if (!drawing) return props.onSelect(null);
            const p = local(e);
            if (p) props.onAddPoint(p);
          }}
          onAccept={props.onAccept}
        />
        <AreaShapes
          areas={f.areas}
          selectedId={props.selectedId}
          drawing={!!drawing}
          hatch={hatch}
          shown={shown}
          local={local}
          onSelect={props.onSelect}
          onAddPoint={props.onAddPoint}
        />
        <VertexHandles
          areas={f.areas}
          selectedId={props.selectedId}
          r={r}
          shown={shown}
          onGrab={setDrag}
        />
        {drawing && <DrawingPath drawing={drawing} r={r} />}
      </g>
    </svg>
  );
}
