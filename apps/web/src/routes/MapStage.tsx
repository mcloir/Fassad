import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Largura a partir da qual o palco usa duas colunas fixas (o `lg` do Tailwind). */
const WIDE = '(min-width: 1024px)';
const MARGIN = 8;

/**
 * Altura que cabe na janela a partir do topo do elemento, recalculada ao rolar e ao redimensionar; em telas
 * estreitas devolve undefined (a página flui normalmente).
 */
function useFitHeight(ref: React.RefObject<HTMLElement | null>): number | undefined {
  const [h, setH] = useState<number | undefined>(undefined);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el || !mq.matches) return setH(undefined);
        const top = Math.max(el.getBoundingClientRect().top, MARGIN);
        setH(Math.max(360, Math.floor(window.innerHeight - top - MARGIN)));
      });
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [ref]);
  return h;
}

/**
 * Palco da tela de mapa: a elevação (ou a tabela) ocupa toda a faixa da direita; à esquerda, os controles rolam
 * e os dados da fachada ficam fixos embaixo. Tudo ocupa a altura útil da janela. Em telas estreitas empilha: elevação
 * primeiro, controles depois.
 */
export function MapStage({
  head,
  controls,
  data,
  bar,
  view,
}: {
  /** Título e resumo da fachada, no alto da coluna da esquerda. */
  head: ReactNode;
  /** Controles e configurações, na coluna da esquerda (rolam). */
  controls: ReactNode;
  /** Dados da fachada, fixos no canto inferior esquerdo. */
  data: ReactNode;
  /** Escolha de visualização, no alto da faixa da direita. */
  bar: ReactNode;
  /** Elevação ou tabela, ocupando toda a faixa da direita. */
  view: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const height = useFitHeight(box);
  return (
    <div
      ref={box}
      className="flex flex-col gap-4 lg:sticky lg:top-2 lg:flex-row"
      style={height === undefined ? undefined : { height }}
    >
      <div className="order-2 flex flex-col gap-3 lg:order-1 lg:h-full lg:w-[26rem] lg:shrink-0">
        <div className="space-y-2 lg:shrink-0">{head}</div>
        <div className="space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">{controls}</div>
        {data}
      </div>
      <div className="order-1 flex min-h-0 min-w-0 flex-col gap-2 lg:order-2 lg:h-full lg:flex-1">
        <div className="flex flex-wrap items-center justify-end gap-2">{bar}</div>
        <div className="flex min-h-0 flex-col lg:flex-1 lg:overflow-auto">{view}</div>
      </div>
    </div>
  );
}
