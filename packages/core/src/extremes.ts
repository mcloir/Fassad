/**
 * Pontos extremos do levantamento: os mais salientes da base (menor medida, logo menor espessura) e os
 * mais profundos (maior medida). Lógica pura; serve ao realce na grade e no desenho da elevação.
 */
import { surveyPoints } from './measurement-points';
import type { Base, Facade } from './model';
import type { Profile } from './profile';
import { measuredPoints, type MeasuredPoint } from './critical-point';

export type ExtremeKind = 'protruding' | 'deep';

export interface RankedPoint {
  point: MeasuredPoint;
  kind: ExtremeKind;
  /** 1 é o mais extremo (o mais saliente ou o mais profundo). */
  order: number;
}

const byThickness = (a: MeasuredPoint, b: MeasuredPoint) =>
  a.tMm - b.tMm || a.xMm - b.xMm || a.cotaMm - b.cotaMm || a.base.localeCompare(b.base);

/**
 * Os `n` pontos de menor espessura (salientes) e os `n` de maior (profundos) entre os medidos.
 * Um ponto nunca é os dois: com poucos pontos, cada lado recebe no máximo metade (`⌊total ÷ 2⌋`).
 * Empate de espessura: menor x, depois menor cota.
 */
export function rankExtremes(points: readonly MeasuredPoint[], n = 3): RankedPoint[] {
  const sorted = [...points].sort(byThickness);
  const k = Math.max(0, Math.min(n, Math.floor(sorted.length / 2)));
  const out: RankedPoint[] = [];
  for (let i = 0; i < k; i++) {
    out.push({ point: sorted[i]!, kind: 'protruding', order: i + 1 });
    out.push({ point: sorted[sorted.length - 1 - i]!, kind: 'deep', order: i + 1 });
  }
  return out;
}

/**
 * Extremos de uma fachada. Com `base` (id de um ponto de medição), só os pontos dele; com `null`,
 * todos os pontos colhidos juntos (ADR 0022: o ranking vale entre todos, com filtro por ponto).
 */
export function facadeExtremes(
  f: Facade,
  profile: Profile,
  base: Base | null,
  n = 3,
): RankedPoint[] {
  const surveyed = new Set(surveyPoints(f.pontosMedicao).map((p) => p.id));
  return rankExtremes(
    measuredPoints(f, profile).filter((p) =>
      base === null ? surveyed.has(p.base) : p.base === base,
    ),
    n,
  );
}
