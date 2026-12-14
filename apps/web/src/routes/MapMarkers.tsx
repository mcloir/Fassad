import type { DecisionPoint } from '@fassad/core';
import { formatNumberOne, formatSignedMm } from '../ui/format';
import { RELIEF_COLORS } from '../ui/fixed-colors';

export type ValueMode = 'total' | 'raw' | 'relief' | 'none';

export const VALUE_MODES: ReadonlyArray<{ value: ValueMode; label: string }> = [
  { value: 'total', label: 'Espessura total' },
  { value: 'raw', label: 'Distância ao arame' },
  { value: 'relief', label: 'Relevo' },
  { value: 'none', label: 'Nenhum' },
];

/** Cor do relevo: vermelho na protuberância (negativo), verde na reentrância (positivo); null se zero. */
export const reliefColor = (d: DecisionPoint): string | null =>
  d.point.tMm < 0 ? RELIEF_COLORS.protrusion : d.point.tMm > 0 ? RELIEF_COLORS.recess : null;

/**
 * Texto do valor de um ponto no modo escolhido (vazio em "Nenhum"). `units` liga a unidade (mm). O relevo
 * é medição − referência, com sinal: negativo é protuberância, positivo é reentrância.
 */
export function valueText(
  d: DecisionPoint,
  mode: ValueMode,
  units = true,
  digits: 0 | 1 = 1,
): string {
  if (mode === 'none') return '';
  if (mode === 'relief') return formatSignedMm(d.point.tMm, units, digits);
  const v = mode === 'raw' ? d.point.medidaMm : d.plannedMm;
  return `${formatNumberOne(v, digits)}${units ? ' mm' : ''}`;
}

const CHIP_H = 18;
const CHAR_W = 6.8;

/** Largura da etiqueta: o texto e, nos pontos destacados, o espaço da forma (▲ ▼ ◆) à esquerda. */
const chipWidth = (text: string, glyph: boolean) => text.length * CHAR_W + 10 + (glyph ? 14 : 0);

/**
 * Quais rótulos cabem, cada um centrado no seu ponto, sem sobrepor outro; o que não couber é omitido (o
 * valor segue na tabela). Os primeiros da lista têm prioridade (selecionado e encaixado, crítico, extremos).
 */
function fitLabels(
  items: ReadonlyArray<{ key: string; x: number; y: number; w: number }>,
): Set<string> {
  const out = new Set<string>();
  const boxes: Array<[number, number, number, number]> = [];
  for (const it of items) {
    const b: [number, number, number, number] = [
      it.x - it.w / 2 - 1,
      it.y - CHIP_H / 2 - 1,
      it.x + it.w / 2 + 1,
      it.y + CHIP_H / 2 + 1,
    ];
    if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
    boxes.push(b);
    out.add(it.key);
  }
  return out;
}

function Glyph({ d, r }: { d: DecisionPoint; r: number }) {
  const outline = { stroke: 'var(--color-surface)', strokeWidth: 1.5 };
  if (d.critical) {
    return (
      <polygon points={`0,${-r} ${r},0 0,${r} ${-r},0`} className="fill-attention" {...outline} />
    );
  }
  if (d.extreme?.kind === 'protruding') {
    return (
      <polygon points={`0,${-r} ${r},${r} ${-r},${r}`} className="fill-negative" {...outline} />
    );
  }
  if (d.extreme?.kind === 'deep') {
    return (
      <polygon points={`${-r},${-r} ${r},${-r} 0,${r}`} className="fill-accent" {...outline} />
    );
  }
  return <circle r={r} className="fill-slate-700 dark:fill-slate-200" {...outline} />;
}

const special = (d: DecisionPoint) => d.critical || d.extreme !== null;

/**
 * Etiqueta com o valor, centrada no ponto: fundo sólido do cartão e texto de alto contraste sobre o mapa de
 * calor. Nos destacados leva a forma (▲ ▼ ◆) à esquerda; no relevo, o contorno é vermelho (protuberância)
 * ou verde (reentrância), além do sinal no número.
 */
function Chip({
  d,
  text,
  mode,
  ring,
}: {
  d: DecisionPoint;
  text: string;
  mode: ValueMode;
  ring: 'selected' | 'snap' | null;
}) {
  const sp = special(d);
  const w = chipWidth(text, sp);
  const border = mode === 'relief' ? reliefColor(d) : null;
  return (
    <>
      {ring && (
        <rect
          x={-w / 2 - 3}
          y={-CHIP_H / 2 - 3}
          width={w + 6}
          height={CHIP_H + 6}
          rx={6}
          fill="none"
          strokeWidth={2}
          className={ring === 'snap' ? 'stroke-accent' : 'stroke-slate-900 dark:stroke-slate-100'}
        />
      )}
      <rect
        x={-w / 2}
        y={-CHIP_H / 2}
        width={w}
        height={CHIP_H}
        rx={4}
        fill="var(--color-surface)"
        strokeWidth={border ? 2 : 1}
        style={{ stroke: border ?? 'var(--color-slate-500)' }}
      />
      {sp && (
        <g transform={`translate(${-w / 2 + 10} 0)`}>
          <Glyph d={d} r={5} />
        </g>
      )}
      <text
        x={sp ? 7 : 0}
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-slate-900 text-[11px] font-medium dark:fill-slate-100"
      >
        {text}
      </text>
    </>
  );
}

/**
 * Pontos medidos sobre o mapa: ● medido, ▲ saliente (1 a 3), ▼ reentrância (1 a 3), ◆ crítico. A forma
 * diz o tipo (a cor não é a única pista). Com valor, a etiqueta fica centrada no ponto (crítico, extremos,
 * selecionado e o que o ímã segura; ou todos). Não recebe cliques: quem seleciona é o mapa (e o ímã).
 */
export function MapMarkers({
  points,
  widthPx,
  heightPx,
  size,
  mode,
  units,
  showAll,
  selectedKey,
  snapKey,
}: {
  points: readonly DecisionPoint[];
  widthPx: number;
  heightPx: number;
  size: { widthMm: number; heightMm: number };
  mode: ValueMode;
  /** Mostra a unidade (mm) junto dos valores. */
  units: boolean;
  /** Rótulo em todos os pontos (os que couberem) e não só nos destacados. */
  showAll: boolean;
  selectedKey: string | null;
  snapKey: string | null;
}) {
  if (widthPx <= 0 || heightPx <= 0) return null;
  const at = (d: DecisionPoint) => ({
    x: (d.point.xMm / size.widthMm) * widthPx,
    y: (1 - d.point.yMm / size.heightMm) * heightPx,
  });
  // No mapa os valores vão em mm inteiros; as casas decimais ficam na tabela e no balão.
  const label = (d: DecisionPoint) => valueText(d, mode, units, 0);
  const active = (d: DecisionPoint) => d.key === selectedKey || d.key === snapKey;
  const wanted = (d: DecisionPoint) => showAll || special(d) || active(d);
  const rank = (d: DecisionPoint) => (active(d) ? 0 : d.critical ? 1 : 2 + (d.extreme?.order ?? 9));
  const fits = fitLabels(
    points
      .filter((d) => wanted(d) && label(d) !== '')
      .sort((a, b) => rank(a) - rank(b))
      .map((d) => ({
        key: d.key,
        ...at(d),
        w: chipWidth(label(d), special(d)),
      })),
  );
  // Sem etiqueta primeiro (ficam por baixo), depois as etiquetas, com as ativas por cima de tudo.
  const layer = (d: DecisionPoint) => (fits.has(d.key) ? 1 : 0) + (active(d) ? 1 : 0);
  const ordered = [...points].sort((a, b) => layer(a) - layer(b));
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      viewBox={`0 0 ${widthPx} ${heightPx}`}
      aria-hidden
    >
      {ordered.map((d) => {
        const { x, y } = at(d);
        const ring = d.key === snapKey ? 'snap' : d.key === selectedKey ? 'selected' : null;
        return (
          <g key={d.key} transform={`translate(${x} ${y})`}>
            {fits.has(d.key) ? (
              <Chip d={d} text={label(d)} mode={mode} ring={ring} />
            ) : (
              <>
                {ring && (
                  <circle
                    r={ring === 'snap' ? 14 : 10}
                    fill="none"
                    strokeWidth={2}
                    className={
                      ring === 'snap' ? 'stroke-accent' : 'stroke-slate-900 dark:stroke-slate-100'
                    }
                  />
                )}
                <Glyph d={d} r={special(d) ? 6 : 3} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
