import { useRef, useState } from 'react';
import { snapTarget, type DecisionPoint } from '@fassad/core';

/**
 * Ímã do cursor (ADR 0022): o marcador mais próximo atrai o ponteiro dentro do raio, com histerese.
 * O cursor do sistema não se move: a tela mostra um anel no marcador. Desligado, ou com Alt
 * segurado, não encaixa em nada.
 */
export function useMagnet(
  points: readonly DecisionPoint[],
  size: { widthMm: number; heightMm: number },
  enabled: boolean,
) {
  const [snapKey, setSnapKey] = useState<string | null>(null);
  const held = useRef<string | null>(null);
  const find = (px: number, py: number, boxW: number, boxH: number, alt: boolean) => {
    if (!enabled || alt || boxW <= 0 || boxH <= 0) return null;
    const cands = points.map((d) => ({
      key: d.key,
      px: (d.point.xMm / size.widthMm) * boxW,
      py: (1 - d.point.yMm / size.heightMm) * boxH,
      tMm: d.point.tMm,
      xMm: d.point.xMm,
      cotaMm: d.point.cotaMm,
    }));
    return snapTarget(cands, { px, py }, held.current);
  };
  const set = (k: string | null) => {
    held.current = k;
    setSnapKey(k);
  };
  return {
    snapKey: enabled ? snapKey : null,
    /** Atualiza o encaixe ao mover o ponteiro. */
    move: (px: number, py: number, boxW: number, boxH: number, alt: boolean) =>
      set(find(px, py, boxW, boxH, alt)),
    /** Ponto que um clique em (px, py) seleciona, ou null se o ímã não pegar nenhum. */
    pick: (px: number, py: number, boxW: number, boxH: number, alt: boolean) => {
      const k = find(px, py, boxW, boxH, alt);
      return points.find((d) => d.key === k) ?? null;
    },
    release: () => set(null),
  };
}
