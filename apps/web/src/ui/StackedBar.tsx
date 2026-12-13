import { swatchStyle, type KindStyle } from './classes';
import { formatM2 } from './units';

export interface BarPart {
  style: KindStyle;
  m2: number;
}

/**
 * Barra empilhada das áreas por classe, com a mesma cor e hachura da legenda do mapa e uma legenda
 * com o valor de cada parte (a cor nunca é a única informação).
 */
export function StackedBar({ parts, label }: { parts: readonly BarPart[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.m2, 0);
  const shown = parts.filter((p) => p.m2 > 0);
  return (
    <div className="space-y-2">
      <div
        role="img"
        aria-label={`${label}: ${shown.map((p) => `${p.style.label} ${formatM2(p.m2)}`).join('; ')}`}
        className="flex h-4 w-full overflow-hidden rounded-sm border border-line text-slate-900 dark:text-slate-100"
      >
        {shown.map((p) => (
          <span
            key={p.style.kind}
            style={{ ...swatchStyle(p.style), width: `${(p.m2 / total) * 100}%`, border: 0 }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {parts.map((p) => (
          <li key={p.style.kind} className="flex items-center gap-1.5">
            <span
              className="h-3 w-4 shrink-0 rounded-sm text-slate-900 dark:text-slate-100"
              style={swatchStyle(p.style)}
              aria-hidden
            />
            {p.style.label}: <span className="tabular-nums">{formatM2(p.m2)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
