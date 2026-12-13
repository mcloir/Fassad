import { useId, type ReactNode, type Ref, type SVGProps } from 'react';

/** Vértices de um polígono no formato do atributo `points` do SVG. */
export const polygonPoints = (poly: Array<{ xMm: number; yMm: number }>) =>
  poly.map((p) => `${p.xMm},${p.yMm}`).join(' ');

/**
 * Moldura SVG da elevação de uma fachada, em mm: `viewBox` em milímetros, eixo y para cima e o
 * padrão de hachura (proporcional à fachada, visível em qualquer tamanho) entregue a quem desenha.
 */
export function ElevationSvg({
  widthMm: w,
  heightMm: h,
  hatchDivisor,
  groupRef,
  children,
  ...svg
}: Omit<SVGProps<SVGSVGElement>, 'children'> & {
  widthMm: number;
  heightMm: number;
  /** Espessura da hachura = tamanho da célula ÷ este valor. */
  hatchDivisor: number;
  groupRef?: Ref<SVGGElement>;
  children: (hatchId: string) => ReactNode;
}) {
  const hatch = useId();
  const cell = Math.max(w, h) / 50;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} {...svg}>
      <defs>
        <pattern id={hatch} width={cell} height={cell} patternUnits="userSpaceOnUse">
          <path
            d={`M0,${cell} L${cell},0`}
            stroke="currentColor"
            strokeWidth={cell / hatchDivisor}
          />
        </pattern>
      </defs>
      <g ref={groupRef} transform={`translate(0,${h}) scale(1,-1)`}>
        {children(hatch)}
      </g>
    </svg>
  );
}
