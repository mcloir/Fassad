import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { type DecisionPoint, type Facade, type Surface } from '@fassad/core';
import { drawMap, type MapMode } from '../ui/map-draw';
import { MAP_GUTTER, type Size } from '../ui/map-fit';
import { MapTip, type HoverAt } from './MapHover';
import { MapMarkers, valueText, type ValueMode } from './MapMarkers';
import { useMagnet } from './useMagnet';
import { ARROWS, freeStep, magnetStep, pointerAt } from './mapKeys';

export interface MapPoint {
  xMm: number;
  yMm: number;
}

/** Altura útil: a da janela menos cabeçalho e barras (cabe sem rolar), com piso de 560 px. */
const maxMapWidth = (widthMm: number, heightMm: number) =>
  Math.round((Math.max(560, window.innerHeight - 260) * widthMm) / heightMm);

/**
 * Desenha no canvas na largura real do elemento (o CSS manda no tamanho) e redesenha quando ele
 * muda, ou quando o tema ou o claro/escuro mudam (variáveis CSS do <html>).
 */
function useDrawnMap(box: RefObject<HTMLDivElement | null>, surface: Surface, mode: MapMode) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [dims, setDims] = useState({ width: 0, height: 0 });
  const { width, height } = dims;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setDims({ width: el.clientWidth, height: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box]);
  useEffect(() => {
    const draw = () => {
      if (canvas.current && width > 0) {
        drawMap(canvas.current, surface, mode, width, window.devicePixelRatio || 1, height);
      }
    };
    draw();
    const mo = new MutationObserver(draw);
    // Só os atributos do tema (as variáveis CSS ficam no style do <html>).
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'data-theme', 'data-mode'],
    });
    return () => mo.disconnect();
  }, [surface, mode, width, height]);
  return { canvas, width, height };
}

function Overlay({
  facade,
  surface,
  selected,
  widthPx,
  heightPx,
}: {
  facade: Facade;
  surface: Surface;
  selected: MapPoint | null;
  widthPx: number;
  heightPx: number;
}) {
  const { widthMm, heightMm } = surface;
  const left = (x: number) => `${(x / widthMm) * 100}%`;
  const bottom = (y: number) => `${(y / heightMm) * 100}%`;
  const wireStep = every(widthPx / Math.max(1, facade.arames.length - 1), 30);
  const floorStep = every((heightPx * (surface.floors[0]?.alturaMm ?? 1)) / heightMm, 14);
  return (
    <>
      {surface.floors.map((p, i) => (
        <div key={p.id}>
          <div
            className="pointer-events-none absolute left-0 right-0 border-t border-slate-500/60"
            style={{ bottom: bottom(p.cotaMm) }}
          />
          {i % floorStep === 0 && (
            <span
              title={p.nome}
              className="pointer-events-none absolute right-full translate-y-1/2 whitespace-nowrap pr-1 text-[11px] leading-none ui-muted"
              style={{ bottom: bottom(p.cotaMm + p.alturaMm / 2) }}
            >
              {shortName(p.nome)}
            </span>
          )}
        </div>
      ))}
      {facade.arames.map((w, i) => (
        <div
          key={w.id}
          className="pointer-events-none absolute bottom-0 top-0 border-l border-dashed border-slate-500/70"
          style={{ left: left(w.xMm) }}
        >
          {i % wireStep === 0 && (
            <span className="absolute -top-5 -translate-x-1/2 text-[11px] leading-none ui-muted">
              {w.rotulo}
            </span>
          )}
        </div>
      ))}
      {selected && (
        <span
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-slate-900 bg-transparent ring-2 ring-surface dark:border-slate-100"
          style={{ left: left(selected.xMm), bottom: bottom(selected.yMm) }}
        />
      )}
    </>
  );
}

/** Rótulo curto do pavimento no eixo: a primeira palavra ("11º", "Térreo"); o nome inteiro vai no título. */
const shortName = (nome: string) => nome.split(' ')[0]!;

/** Mostra um rótulo a cada `k`, para que dois não se sobreponham (cada um ocupa `need` px). */
const every = (spacingPx: number, need: number) =>
  Math.max(1, Math.ceil(need / Math.max(1, spacingPx)));

/** Anúncio, para leitores de tela, do ponto selecionado. */
function SelectedStatus({ facade, point }: { facade: Facade; point: DecisionPoint | null }) {
  const wire = point && facade.arames.find((w) => w.id === point.point.arameId)?.rotulo;
  return (
    <p className="sr-only" role="status" aria-live="polite">
      {point
        ? `Selecionado: arame ${wire ?? ''}, espessura total ${valueText(point, 'total')}`
        : ''}
    </p>
  );
}

export interface MapCanvasProps {
  facade: Facade;
  surface: Surface;
  mode: MapMode;
  selected: MapPoint | null;
  onSelect: (p: MapPoint) => void;
  points: readonly DecisionPoint[];
  magnet: boolean;
  valueMode: ValueMode;
  units: boolean;
  showAll: boolean;
  cutOf: (key: string) => number;
  /** Tamanho fixo (px) do mapa desenhado, para o ajuste à área e o zoom; sem ele o mapa ocupa a largura. */
  size?: Size;
}

/** Mapa da fachada: canvas com as células, rótulos de arames e pavimentos, e o ponto inspecionado. */
export function MapCanvas({
  facade,
  surface,
  mode,
  selected,
  onSelect,
  points,
  magnet,
  valueMode,
  units,
  showAll,
  cutOf,
  size,
}: MapCanvasProps) {
  const fixed = size !== undefined && size.w > 0 && size.h > 0;
  const { widthMm, heightMm } = surface;
  const box = useRef<HTMLDivElement>(null);
  const { canvas, width, height } = useDrawnMap(box, surface, mode);
  const [hover, setHover] = useState<HoverAt | null>(null);
  const at = (e: MouseEvent | PointerEvent) => pointerAt(box.current!, e, widthMm, heightMm);
  const mag = useMagnet(points, { widthMm, heightMm }, magnet);
  const selectedPoint =
    points.find((d) => d.point.xMm === selected?.xMm && d.point.yMm === selected?.yMm) ?? null;
  const snapped = points.find((d) => d.key === mag.snapKey) ?? null;
  const pick = (e: MouseEvent) => {
    const a = at(e);
    const hit = mag.pick(a.px, a.py, a.boxW, a.boxH, e.altKey);
    onSelect(hit ? { xMm: hit.point.xMm, yMm: hit.point.yMm } : a);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return mag.release();
    const dir = ARROWS[e.key];
    if (!dir && e.key !== 'Enter') return;
    e.preventDefault();
    const jumped =
      magnet && dir ? magnetStep(points, selectedPoint?.key ?? null, dir, surface) : undefined;
    if (jumped !== undefined) return jumped && onSelect(jumped);
    onSelect(freeStep(selected, dir ?? [0, 0], surface, e.shiftKey));
  };

  return (
    <div className={fixed ? '' : 'flex justify-center'}>
      <div
        className={fixed ? 'mx-auto' : 'w-full pl-10 pt-6 sm:pl-20'}
        style={
          fixed
            ? {
                width: size.w + MAP_GUTTER.left + MAP_GUTTER.right,
                padding: `${MAP_GUTTER.top}px ${MAP_GUTTER.right}px ${MAP_GUTTER.bottom}px ${MAP_GUTTER.left}px`,
              }
            : { maxWidth: maxMapWidth(widthMm, heightMm) + 80 }
        }
      >
        <div
          ref={box}
          className={`relative cursor-crosshair rounded-sm outline-offset-4 ${fixed ? '' : 'w-full'}`}
          style={
            fixed ? { width: size.w, height: size.h } : { aspectRatio: `${widthMm} / ${heightMm}` }
          }
          role="application"
          tabIndex={0}
          aria-label={`Mapa da fachada ${facade.nome}. Passe o mouse para ver o ponto; clique, ou use as setas, para fixar e inspecionar.`}
          onClick={pick}
          onPointerMove={(e) => {
            const a = at(e);
            setHover(e.pointerType === 'mouse' ? a : null);
            mag.move(a.px, a.py, a.boxW, a.boxH, e.altKey);
          }}
          onPointerLeave={() => {
            setHover(null);
            mag.release();
          }}
          onKeyDown={onKey}
        >
          <canvas ref={canvas} className="block h-full w-full border border-line" />
          <MapTip hover={hover} snapped={snapped} surface={surface} facade={facade} cutOf={cutOf} />
          <Overlay
            facade={facade}
            surface={surface}
            selected={selected}
            widthPx={width}
            heightPx={height}
          />
          <MapMarkers
            points={points}
            widthPx={width}
            heightPx={height}
            size={{ widthMm, heightMm }}
            mode={valueMode}
            units={units}
            showAll={showAll}
            selectedKey={selectedPoint?.key ?? null}
            snapKey={mag.snapKey}
          />
        </div>
        <SelectedStatus facade={facade} point={selectedPoint} />
      </div>
    </div>
  );
}
