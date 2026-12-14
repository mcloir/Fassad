import { neighborPoint, type DecisionPoint, type Direction, type Surface } from '@fassad/core';
import type { MapPoint } from './MapCanvas';

export const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** Mantém o ponto dentro da fachada. */
export function clampPoint(p: MapPoint, s: Pick<Surface, 'widthMm' | 'heightMm'>): MapPoint {
  return {
    xMm: Math.min(s.widthMm, Math.max(0, p.xMm)),
    yMm: Math.min(s.heightMm, Math.max(0, p.yMm)),
  };
}

/** Passo livre pelo teclado (sem ímã): uma célula, ou dez com Shift, a partir da seleção ou do centro. */
export function freeStep(
  from: MapPoint | null,
  dir: [number, number],
  s: Pick<Surface, 'widthMm' | 'heightMm' | 'effectiveResolutionMm'>,
  shift: boolean,
): MapPoint {
  const step = s.effectiveResolutionMm * (shift ? 10 : 1);
  const at = from ?? { xMm: s.widthMm / 2, yMm: s.heightMm / 2 };
  return clampPoint({ xMm: at.xMm + dir[0] * step, yMm: at.yMm + dir[1] * step }, s);
}

/** Posição do ponteiro: em mm da fachada (origem embaixo) e em px dentro da caixa do mapa. */
export function pointerAt(
  box: HTMLElement,
  e: { clientX: number; clientY: number },
  widthMm: number,
  heightMm: number,
) {
  const r = box.getBoundingClientRect();
  return {
    ...clampPoint(
      {
        xMm: ((e.clientX - r.left) / r.width) * widthMm,
        yMm: heightMm - ((e.clientY - r.top) / r.height) * heightMm,
      },
      { widthMm, heightMm },
    ),
    px: e.clientX - r.left,
    py: e.clientY - r.top,
    boxW: r.width,
    boxH: r.height,
  };
}

const nameOf = (dir: [number, number]): Direction =>
  dir[0] < 0 ? 'left' : dir[0] > 0 ? 'right' : dir[1] > 0 ? 'up' : 'down';

/**
 * Salto de ponto em ponto pelo teclado (ímã ligado): o vizinho na direção, ou, sem seleção, o ponto
 * mais perto do centro. `undefined` = sem pontos (vale o passo livre); `null` = sem vizinho.
 */
export function magnetStep(
  points: readonly DecisionPoint[],
  selectedKey: string | null,
  dir: [number, number],
  surface: Pick<Surface, 'widthMm' | 'heightMm'>,
): MapPoint | null | undefined {
  if (points.length === 0) return undefined;
  const flat = points.map((d) => ({ key: d.key, xMm: d.point.xMm, yMm: d.point.yMm }));
  const dist = (p: { xMm: number; yMm: number }) =>
    (p.xMm - surface.widthMm / 2) ** 2 + (p.yMm - surface.heightMm / 2) ** 2;
  const key =
    selectedKey === null
      ? flat.reduce((a, b) => (dist(b) < dist(a) ? b : a)).key
      : neighborPoint(flat, selectedKey, nameOf(dir));
  const hit = flat.find((p) => p.key === key);
  return hit ? { xMm: hit.xMm, yMm: hit.yMm } : null;
}
