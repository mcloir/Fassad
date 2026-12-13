import { ElevationSvg, polygonPoints } from './Elevation';
import { formatM } from './units';

export type SketchShape = Array<{ xMm: number; yMm: number }>;

/** Arame no esboço: existente, travado, a criar (tracejado) ou a remover (tracejado fino). */
export interface SketchWire {
  xMm: number;
  kind: 'existente' | 'travado' | 'novo' | 'remover';
}

/** Ponto medido no esboço; os extremos (saliente ou profundo) levam forma e tamanho próprios. */
export interface SketchPoint {
  xMm: number;
  yMm: number;
  extreme?: { kind: 'protruding' | 'deep'; order: number } | undefined;
}

export interface SketchProps {
  /** Pontos medidos do levantamento; com eles o esboço vira a malha medida da fachada. */
  pontos?: SketchPoint[];
  /** Rótulos dos eixos (arames no alto, pavimentos à esquerda), só com os pontos medidos. */
  rotulos?: {
    arames: Array<{ xMm: number; texto: string }>;
    pavimentos: Array<{ yMm: number; texto: string }>;
  };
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
  if (!(w > 0) || !(h > 0)) return null;
  const label = `Esboço da fachada de ${formatM(w)} por ${formatM(h)}: ${props.pavimentos.length} pavimentos, ${props.vaos.length} vãos, ${props.arames.length} arames.`;
  return (
    <figure className="space-y-2">
      <ElevationSvg
        widthMm={w}
        heightMm={h}
        hatchDivisor={6}
        padLeftMm={props.rotulos ? Math.max(w, h) / 12 : 0}
        padTopMm={props.rotulos ? Math.max(w, h) / 30 : 0}
        overlay={
          props.rotulos && (
            <AxisLabels labels={props.rotulos} heightMm={h} sizeMm={Math.max(w, h) / 60} />
          )
        }
        role="img"
        aria-label={label}
        preserveAspectRatio="xMidYMid meet"
        className="max-h-[max(28rem,calc(100vh-20rem))] w-full text-slate-600 dark:text-slate-300"
      >
        {(hatch) => (
          <>
            <rect width={w} height={h} className="fill-surface" />
            {props.zonasTela.map((z, i) => (
              <polygon
                key={`z${i}`}
                points={polygonPoints(z)}
                fill={`url(#${hatch})`}
                stroke="currentColor"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {props.vaos.map((v, i) => (
              <polygon
                key={`v${i}`}
                points={polygonPoints(v)}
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
            {props.pontos && <MeasuredPoints points={props.pontos} sizeMm={Math.max(w, h) / 150} />}
            <rect
              width={w}
              height={h}
              fill="none"
              className={LINES.contorno.className}
              strokeWidth={LINES.contorno.width}
              vectorEffect="non-scaling-stroke"
            />
          </>
        )}
      </ElevationSvg>
      <SketchLegend only={props.pontos ? props : undefined} />
    </figure>
  );
}

/** Marcadores do levantamento: círculo neutro; triângulo para cima (saliente) ou para baixo (profundo), maior = mais extremo. */
const SIZE_BY_ORDER = [0, 2.6, 2, 1.6];

function MeasuredPoints({ points, sizeMm: s }: { points: SketchPoint[]; sizeMm: number }) {
  return (
    <>
      {points.map((p, i) => {
        if (!p.extreme) {
          return <circle key={i} cx={p.xMm} cy={p.yMm} r={s * 0.6} className="fill-slate-500" />;
        }
        const { kind, order } = p.extreme;
        const r = s * (SIZE_BY_ORDER[order] ?? 1.6);
        const up = kind === 'protruding' ? 1 : -1;
        const pts = [
          [p.xMm, p.yMm + up * r * 1.2],
          [p.xMm - r, p.yMm - up * r * 0.8],
          [p.xMm + r, p.yMm - up * r * 0.8],
        ]
          .map((q) => q.join(','))
          .join(' ');
        return (
          <g key={i}>
            {order === 1 && (
              <circle
                cx={p.xMm}
                cy={p.yMm}
                r={r * 1.7}
                fill="none"
                className={kind === 'protruding' ? 'stroke-negative' : 'stroke-attention'}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            )}
            <polygon
              points={pts}
              className={kind === 'protruding' ? 'fill-negative' : 'fill-attention'}
              stroke="currentColor"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
    </>
  );
}

/** Rótulos dos eixos em texto normal (fora do grupo espelhado): arames no alto, pavimentos à esquerda. */
function AxisLabels({
  labels,
  heightMm,
  sizeMm: s,
}: {
  labels: NonNullable<SketchProps['rotulos']>;
  heightMm: number;
  sizeMm: number;
}) {
  const every = Math.max(1, Math.ceil(labels.arames.length / 14));
  return (
    <g className="fill-slate-500 dark:fill-slate-400" fontSize={s} aria-hidden>
      {labels.arames.map((a, i) =>
        i % every === 0 ? (
          <text key={`a${i}`} x={a.xMm} y={-s * 0.5} textAnchor="middle">
            {a.texto}
          </text>
        ) : null,
      )}
      {labels.pavimentos.map((p, i) => (
        <text key={`p${i}`} x={-s * 0.4} y={heightMm - p.yMm + s * 0.35} textAnchor="end">
          {p.texto}
        </text>
      ))}
    </g>
  );
}

function SketchLegend({ only }: { only?: SketchProps | undefined }) {
  const shown = only
    ? LEGEND.filter(([kind]) => {
        if (kind === 'junta') return only.juntasMm.length > 0;
        if (kind === 'contorno' || kind === 'piso') return true;
        return only.arames.some((a) => a.kind === kind);
      })
    : LEGEND;
  return (
    <figcaption>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs ui-muted">
        {shown.map(([kind, text]) => (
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
        {only?.pontos && <PointsLegend />}
      </ul>
    </figcaption>
  );
}

function PointsLegend() {
  return (
    <>
      <li className="flex items-center gap-1.5">
        <svg width="12" height="12" aria-hidden>
          <circle cx="6" cy="6" r="3" className="fill-slate-500" />
        </svg>
        Ponto medido
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="14" height="14" aria-hidden>
          <polygon points="7,1 1,12 13,12" className="fill-negative stroke-current" />
        </svg>
        Mais saliente (▲; o maior é o 1º)
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="14" height="14" aria-hidden>
          <polygon points="7,13 1,2 13,2" className="fill-attention stroke-current" />
        </svg>
        Mais profundo (▼; o maior é o 1º)
      </li>
    </>
  );
}
