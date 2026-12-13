import { useEffect, useRef, useState } from 'react';
import type { Surface } from '@fassad/core';
import { drawMap } from './map-draw';

const THUMB_HEIGHT_PX = 200;

/** Miniatura do mapa de classes: altura fixa, largura pela proporção da fachada, nítida em qualquer tela. */
export function MapThumb({ surface, label }: { surface: Surface; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [avail, setAvail] = useState(0);
  const ratio = surface.heightMm / surface.widthMm;
  const width = Math.max(0, Math.floor(Math.min(avail, THUMB_HEIGHT_PX / ratio)));
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setAvail(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const draw = () => {
      if (canvas.current && width > 0) {
        drawMap(canvas.current, surface, 'classes', width, window.devicePixelRatio || 1);
      }
    };
    draw();
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'data-theme', 'data-mode'],
    });
    return () => mo.disconnect();
  }, [surface, width]);
  return (
    <div
      ref={box}
      className="flex w-full justify-center text-slate-900 dark:text-slate-100"
      style={{ minHeight: THUMB_HEIGHT_PX }}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className="block border border-line"
        style={{ width, height: Math.round(width * ratio) }}
      />
    </div>
  );
}
