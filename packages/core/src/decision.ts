/**
 * Aba Decisão (ADR 0022): espessura total planejada por ponto, marcadores (extremos e crítico),
 * ímã do cursor e salto entre pontos pelo teclado. Lógica pura; a tela só desenha.
 */
import type { Base, CriticalPointDecision, Facade } from './model';
import type { Profile } from './profile';
import { facadeExtremes, type ExtremeKind } from './extremes';
import { measuredPoints, type MeasuredPoint } from './critical-point';

/** Raio do ímã em px, inclusivo; a área de clique do marcador tem pelo menos isto. */
export const SNAP_RADIUS_PX = 24;
/** Quanto o raio cresce para soltar o ponto já encaixado (histerese). */
export const SNAP_RELEASE_FACTOR = 1.25;

const bad = (x: number) => !Number.isFinite(x);

export const decisionKey = (p: { arameId: string; pavimentoId: string; base: string }): string =>
  `${p.arameId}\u0000${p.pavimentoId}\u0000${p.base}`;

/** Espessura total planejada: `t' = t + Δ + ajuste do pavimento` (a mesma regra do cenário). */
export const plannedThicknessMm = (tMm: number, deltaMm: number, floorAdjustMm = 0): number =>
  tMm + deltaMm + floorAdjustMm;

export interface DecisionPoint {
  key: string;
  point: MeasuredPoint;
  /** Espessura total planejada; no ponto crítico, `e_min − c`. */
  plannedMm: number;
  extreme: { kind: ExtremeKind; order: number } | null;
  critical: boolean;
}

export interface DecisionOptions {
  deltaMm: number;
  /** Ajuste por pavimento (id → mm), do cenário. */
  floorAdjustMm?: (floorId: string) => number;
  /** Ponto crítico em edição ou salvo; ignorado se não for um ponto medido da fachada. */
  critical?: CriticalPointDecision | null;
  /** Ponto de medição que filtra o ranking de extremos; null = todos. */
  extremesBase: Base | null;
}

/** Pontos medidos da fachada com valor planejado, posto no ranking (3 e 3) e marca de crítico. */
export function decisionPoints(f: Facade, profile: Profile, o: DecisionOptions): DecisionPoint[] {
  const ranks = new Map(
    facadeExtremes(f, profile, o.extremesBase).map((r) => [decisionKey(r.point), r]),
  );
  const crit = o.critical ? decisionKey(o.critical) : null;
  return measuredPoints(f, profile).map((point) => {
    const key = decisionKey(point);
    const critical = key === crit;
    const rank = ranks.get(key);
    return {
      key,
      point,
      critical,
      plannedMm: critical
        ? o.critical!.espessuraMinimaMm - o.critical!.cortesMm
        : plannedThicknessMm(point.tMm, o.deltaMm, o.floorAdjustMm?.(point.pavimentoId) ?? 0),
      extreme: rank ? { kind: rank.kind, order: rank.order } : null,
    };
  });
}

export interface SnapCandidate {
  key: string;
  /** Centro do marcador em px, no mesmo referencial do cursor. */
  px: number;
  py: number;
  tMm: number;
  xMm: number;
  cotaMm: number;
}

const tie = (a: SnapCandidate, b: SnapCandidate) =>
  a.tMm - b.tMm || a.xMm - b.xMm || a.cotaMm - b.cotaMm || a.key.localeCompare(b.key);

/**
 * Marcador que atrai o cursor: o mais próximo dentro do raio (inclusivo); empate por menor `t`, x e
 * cota. Histerese: o já encaixado (`currentKey`) só é solto além de `1,25 × raio`, ou quando outro
 * ficou estritamente mais perto. Entradas não finitas são ignoradas.
 */
export function snapTarget(
  candidates: readonly SnapCandidate[],
  cursor: { px: number; py: number },
  currentKey: string | null = null,
  radiusPx: number = SNAP_RADIUS_PX,
): string | null {
  if (bad(cursor.px) || bad(cursor.py) || bad(radiusPx) || radiusPx < 0) return null;
  const valid = candidates.filter((c) => !bad(c.px) && !bad(c.py) && !bad(c.tMm));
  const dist = (c: SnapCandidate) => Math.hypot(c.px - cursor.px, c.py - cursor.py);
  const best = nearestWithin(valid, dist, radiusPx);
  const current = valid.find((c) => c.key === currentKey);
  const holds = current !== undefined && dist(current) <= radiusPx * SNAP_RELEASE_FACTOR;
  if (holds && (best === null || best.key === current.key || dist(best) >= dist(current))) {
    return current.key;
  }
  return best ? best.key : null;
}

function nearestWithin(
  valid: readonly SnapCandidate[],
  dist: (c: SnapCandidate) => number,
  radiusPx: number,
): SnapCandidate | null {
  let best: SnapCandidate | null = null;
  for (const c of valid) {
    const d = dist(c);
    if (d > radiusPx) continue;
    const bd = best === null ? Infinity : dist(best);
    if (d < bd || (d === bd && best !== null && tie(c, best) < 0)) best = c;
  }
  return best;
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/**
 * Ponto vizinho na direção (teclado): entre os que ficam à frente, o de menor `along + 3 × lateral`
 * (prefere o alinhado). Sem origem ou sem vizinho: `null`. `up` é a cota maior.
 */
export function neighborPoint(
  points: ReadonlyArray<{ key: string; xMm: number; yMm: number }>,
  fromKey: string | null,
  dir: Direction,
): string | null {
  const from = points.find((p) => p.key === fromKey);
  if (!from) return null;
  const [dx, dy] = (
    { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] } as Record<
      Direction,
      [number, number]
    >
  )[dir];
  let best: string | null = null;
  let bestScore = Infinity;
  for (const p of points) {
    if (p.key === from.key || bad(p.xMm) || bad(p.yMm)) continue;
    const ex = p.xMm - from.xMm;
    const ey = p.yMm - from.yMm;
    const along = ex * dx + ey * dy;
    if (along <= 0) continue;
    const score = along + 3 * Math.abs(ex * dy - ey * dx);
    if (score < bestScore) {
      best = p.key;
      bestScore = score;
    }
  }
  return best;
}
