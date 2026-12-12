import { useId } from 'react';
import { formatM } from './units';

export type SketchShape = Array<{ xMm: number; yMm: number }>;

/** Arame no esboço: existente, travado, a criar (tracejado) ou a remover (tracejado fino). */
export interface SketchWire {
  xMm: number;
  kind: 'existente' | 'travado' | 'novo' | 'remover';
}

export interface SketchProps {
  larguraMm: number;
  alturaMm: number;
  pavimentos: Array<{ cotaMm: number; alturaMm: number }>;
  vaos: SketchShape[];
  zonasTela: SketchShape[];
  juntasMm: number[];
  arames: SketchWire[];
}

/** Estilo de cada elemento: traço, espessura e padrão (a legenda usa o mesmo, então nunca diverge). */
const LINES = {
  contorno: { className: 'stroke-slate-700 dark:stroke-slate-200', width: 2, dash: undefined },
  piso: { className: 'stroke-slate-400 dark:stroke-slate-500', width: 1, dash: undefined },
  junta: { className: 'stroke-slate-500 dark:stroke-slate-400', width: 1.5, dash: '6 4' },
  existente: { className: 'stroke-accent', width: 2, dash: undefined },
  travado: { className: 'stroke-accent', width: 3, dash: undefined },
  novo: { className: 'stroke-accent', width: 2, dash: '8 4' },
  remover: { className: 'stroke-negative', width: 2, dash: '2 4' },
} as const;

type LineKind = keyof typeof LINES;

const LEGEND: Array<[LineKind, string]> = [
  ['contorno', 'Contorno'],
  ['piso', 'Linha de piso'],
  ['junta', 'Junta vertical'],
  ['existente', 'Arame'],
  ['travado', 'Arame travado'],
  ['novo', 'Arame a criar'],
  ['remover', 'Arame a remover'],
];

const points = (shape: SketchShape) => shape.map((p) => `${p.xMm},${p.yMm}`).join(' ');

/** Linha vertical ou horizontal em unidades de mm; a espessura não escala com o desenho. */
function Line({ kind, ...p }: { kind: LineKind; x1: number; y1: number; x2: number; y2: number }) {
  const s = LINES[kind];
  return (
    <line
      {...p}
      className={s.className}
      strokeWidth={s.width}
      strokeDasharray={s.dash}
      vectorEffect="non-scaling-stroke"
    />
  );
}

/**
 * Esboço da elevação da fachada, em SVG. Cores só por tokens; cada elemento também tem um traço ou
 * padrão próprio (cheio, tracejado, hachura), então o desenho não depende só da cor.
 */
export function FacadeSketch(props: SketchProps) {
  const { larguraMm: w, alturaMm: h } = props;
  const hatch = useId();
  if (!(w > 0) || !(h > 0)) return null;
  // Hachura proporcional à fachada: visível em qualquer tamanho de desenho.
  const cell = Math.max(w, h) / 50;
  const label = `Esboço da fachada de ${formatM(w)} por ${formatM(h)}: ${props.pavimentos.length} pavimentos, ${props.vaos.length} vãos, ${props.arames.length} arames.`;
  return (
    <figure className="space-y-2">
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="xMidYMid meet"
        className="max-h-[28rem] w-full text-slate-600 dark:text-slate-300"
      >
        <defs>
          <pattern id={hatch} width={cell} height={cell} patternUnits="userSpaceOnUse">
            <path d={`M0,${cell} L${cell},0`} stroke="currentColor" strokeWidth={cell / 6} />
          </pattern>
        </defs>
        <g transform={`translate(0,${h}) scale(1,-1)`}>
          <rect width={w} height={h} className="fill-surface" />
          {props.zonasTela.map((z, i) => (
            <polygon
              key={`z${i}`}
              points={points(z)}
              fill={`url(#${hatch})`}
              stroke="currentColor"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {props.vaos.map((v, i) => (
            <polygon
              key={`v${i}`}
              points={points(v)}
              className="fill-slate-300 stroke-slate-500 dark:fill-slate-700 dark:stroke-slate-400"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {props.pavimentos.slice(1).map((p, i) => (
            <Line key={`p${i}`} kind="piso" x1={0} y1={p.cotaMm} x2={w} y2={p.cotaMm} />
          ))}
          {props.juntasMm.map((x, i) => (
            <Line key={`j${i}`} kind="junta" x1={x} y1={0} x2={x} y2={h} />
          ))}
          {props.arames.map((a, i) => (
            <Line key={`a${i}`} kind={a.kind} x1={a.xMm} y1={0} x2={a.xMm} y2={h} />
          ))}
          <rect
            width={w}
            height={h}
            fill="none"
            className={LINES.contorno.className}
            strokeWidth={LINES.contorno.width}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      </svg>
      <SketchLegend />
    </figure>
  );
}

function SketchLegend() {
  return (
    <figcaption>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs ui-muted">
        {LEGEND.map(([kind, text]) => (
          <li key={kind} className="flex items-center gap-1.5">
            <svg width="24" height="8" aria-hidden className="text-slate-600">
              <line
                x1="0"
                y1="4"
                x2="24"
                y2="4"
                className={LINES[kind].className}
                strokeWidth={LINES[kind].width}
                strokeDasharray={LINES[kind].dash}
              />
            </svg>
            {text}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <svg width="24" height="10" aria-hidden className="text-slate-600 dark:text-slate-300">
            <rect
              width="24"
              height="10"
              className="fill-slate-300 stroke-slate-500 dark:fill-slate-700"
            />
          </svg>
          Vão
        </li>
        <li className="flex items-center gap-1.5">
          <svg width="24" height="10" aria-hidden className="text-slate-600 dark:text-slate-300">
            <path
              d="M-2,10 L10,-2 M6,12 L18,0 M14,12 L26,0"
              stroke="currentColor"
              strokeWidth="3"
            />
          </svg>
          Zona de tela
        </li>
      </ul>
    </figcaption>
  );
}
