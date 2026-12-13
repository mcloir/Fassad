import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { type Facade, type Surface } from '@fassad/core';
import { drawMap, type MapMode } from '../ui/map-draw';
import { HoverTip, type HoverAt } from './MapHover';

export interface MapPoint {
  xMm: number;
  yMm: number;
}

/** Altura útil de pelo menos 560 px: janela baixa não pode encolher o mapa até ficar ilegível. */
const maxMapWidth = (widthMm: number, heightMm: number) =>
  Math.round((Math.max(560, window.innerHeight * 0.7) * widthMm) / heightMm);

/**
 * Desenha no canvas na largura real do elemento (o CSS manda no tamanho) e redesenha quando ele
 * muda, ou quando o tema ou o claro/escuro mudam (variáveis CSS do <html>).
 */
function useDrawnMap(box: RefObject<HTMLDivElement | null>, surface: Surface, mode: MapMode) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box]);
  useEffect(() => {
    const draw = () => {
      if (canvas.current && width > 0) {
        drawMap(canvas.current, surface, mode, width, window.devicePixelRatio || 1);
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
  }, [surface, mode, width]);
  return { canvas, width };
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

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** Mapa da fachada: canvas com as células, rótulos de arames e pavimentos, e o ponto inspecionado. */
export function MapCanvas({
  facade,
  surface,
  mode,
  selected,
  onSelect,
}: {
  facade: Facade;
  surface: Surface;
  mode: MapMode;
  selected: MapPoint | null;
  onSelect: (p: MapPoint) => void;
}) {
  const { widthMm, heightMm } = surface;
  const box = useRef<HTMLDivElement>(null);
  const { canvas, width } = useDrawnMap(box, surface, mode);
  const clamp = (p: MapPoint): MapPoint => ({
    xMm: Math.min(widthMm, Math.max(0, p.xMm)),
    yMm: Math.min(heightMm, Math.max(0, p.yMm)),
  });

  const [hover, setHover] = useState<HoverAt | null>(null);
  const at = (e: MouseEvent | PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return {
      ...clamp({
        xMm: ((e.clientX - r.left) / r.width) * widthMm,
        yMm: heightMm - ((e.clientY - r.top) / r.height) * heightMm,
      }),
      px: e.clientX - r.left,
      py: e.clientY - r.top,
      boxW: r.width,
    };
  };
  const pick = (e: MouseEvent) => onSelect(at(e));

  const onKey = (e: KeyboardEvent) => {
    const dir = ARROWS[e.key];
    if (!dir && e.key !== 'Enter') return;
    e.preventDefault();
    const step = surface.effectiveResolutionMm * (e.shiftKey ? 10 : 1);
    const from = selected ?? { xMm: widthMm / 2, yMm: heightMm / 2 };
    const [dx, dy] = dir ?? [0, 0];
    onSelect(clamp({ xMm: from.xMm + dx * step, yMm: from.yMm + dy * step }));
  };

  return (
    <div className="flex justify-center">
      <div
        className="w-full pl-10 pt-6 sm:pl-20"
        style={{ maxWidth: maxMapWidth(widthMm, heightMm) + 80 }}
      >
        <div
          ref={box}
          className="relative w-full cursor-crosshair rounded-sm outline-offset-4"
          style={{ aspectRatio: `${widthMm} / ${heightMm}` }}
          role="application"
          tabIndex={0}
          aria-label={`Mapa da fachada ${facade.nome}. Passe o mouse para ver o ponto; clique, ou use as setas, para fixar e inspecionar.`}
          onClick={pick}
          onPointerMove={(e) => setHover(e.pointerType === 'mouse' ? at(e) : null)}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
        >
          <canvas ref={canvas} className="block h-full w-full border border-line" />
          {hover && <HoverTip surface={surface} at={hover} />}
          <Overlay
            facade={facade}
            surface={surface}
            selected={selected}
            widthPx={width}
            heightPx={Math.round((width * heightMm) / widthMm)}
          />
        </div>
      </div>
    </div>
  );
}
