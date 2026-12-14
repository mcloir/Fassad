import { useEffect, useRef, useState } from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { Card } from '../ui/kit';
import { fitMapSize, stepZoom, ZOOM_MAX, ZOOM_MIN, type Size } from '../ui/map-fit';
import { MapCanvas, type MapCanvasProps } from './MapCanvas';

/** Mede a área útil de um elemento (px) e acompanha o redimensionamento. */
function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, size };
}

/**
 * Elevação da fachada num cartão que ocupa o espaço disponível: o mapa abre ajustado para caber inteiro (esticado
 * na horizontal para as etiquetas), com botões de ampliar, reduzir e ajustar. Ampliado, o cartão rola.
 */
export function ElevationPanel(props: Omit<MapCanvasProps, 'size'>) {
  const { ref, size } = useBoxSize();
  const [zoom, setZoom] = useState(1);
  const fit = fitMapSize(size, props.surface, zoom);
  const btn = 'ui-icon-btn disabled:opacity-40';
  return (
    <Card className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <div className="flex items-center gap-1">
        <button
          type="button"
          className={btn}
          aria-label="Ampliar"
          title="Ampliar"
          disabled={zoom >= ZOOM_MAX}
          onClick={() => setZoom(stepZoom(zoom, 1))}
        >
          <ZoomIn className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          className={btn}
          aria-label="Reduzir"
          title="Reduzir"
          disabled={zoom <= ZOOM_MIN}
          onClick={() => setZoom(stepZoom(zoom, -1))}
        >
          <ZoomOut className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          className={btn}
          aria-label="Ajustar à tela"
          title="Ajustar à tela"
          disabled={zoom === 1}
          onClick={() => setZoom(1)}
        >
          <Maximize className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <span className="ml-1 text-xs tabular-nums ui-muted" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
      </div>
      <div ref={ref} className="h-[70vh] min-h-0 overflow-auto lg:h-auto lg:flex-1">
        {fit.w > 0 && <MapCanvas {...props} size={fit} />}
      </div>
    </Card>
  );
}
