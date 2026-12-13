import { useEffect, useRef, useState } from 'react';
import type { Surface } from '@fassad/core';
import { drawMap } from './map-draw';

/** Miniatura do mapa de classes de uma fachada (mesmo desenho do mapa, em tamanho pequeno). */
export function MapThumb({ surface, label }: { surface: Surface; label: string }) {
  const box = useRef<HTMLDivElement>(null);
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
    <div ref={box} className="w-full text-slate-900 dark:text-slate-100">
      <canvas ref={canvas} role="img" aria-label={label} className="block w-full" />
    </div>
  );
}
