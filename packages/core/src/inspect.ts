/**
 * Inspeção de um ponto da fachada (PROMPT-APP §6, Fase 3): dado x e y em mm, devolve medida,
 * espessura, classe e composição das camadas daquela célula. Lógica pura.
 */
import type { Base } from './model';
import { planLayers, type LayerPlan } from './layers';
import { columns, findCell, KIND, NO_POINT, rows, type Surface } from './surface';

export type InspectKind = 'no-data' | 'opening' | LayerPlan['kind'];

export interface Inspection {
  kind: InspectKind;
  xMm: number;
  yMm: number;
  floorName: string | null;
  base: Base | null;
  /** Espessura `t` e medida `m = t + d₀` interpoladas no ponto (null sem dado ou em vão). */
  thicknessMm: number | null;
  measureMm: number | null;
  /** Quanto remover da base para chegar ao mínimo de uma camada (só no corte). */
  cutDepthMm: number | null;
  plan: LayerPlan | null;
}

const KIND_NAME: Record<number, InspectKind> = {
  [KIND.noData]: 'no-data',
  [KIND.opening]: 'opening',
  [KIND.cut]: 'cut',
  [KIND.single]: 'single-layer',
  [KIND.mesh]: 'layers-with-mesh',
  [KIND.out]: 'out-of-range',
};

/** Inspeciona o ponto (x, y); `null` se estiver fora da fachada. */
export function inspectAt(s: Surface, xMm: number, yMm: number): Inspection | null {
  const nx = columns(s);
  if (nx === 0 || rows(s) === 0) return null;
  if (!(xMm >= 0 && xMm <= s.widthMm && yMm >= 0 && yMm <= s.heightMm)) return null;
  const c = findCell(s.xs, xMm);
  const r = findCell(s.ys, yMm);
  const i = r * nx + c;
  const kind = KIND_NAME[s.kind[i]!]!;
  const floor = s.rowFloor[r]! >= 0 ? s.floors[s.rowFloor[r]!]! : null;
  const t = s.t[i]!;
  const has = Number.isFinite(t);
  const plan = has ? planLayers(t, s.layers) : null;
  return {
    kind,
    xMm,
    yMm,
    floorName: floor?.nome ?? null,
    base: floor && s.rowBase[r]! !== NO_POINT ? (s.pointIds[s.rowBase[r]!] ?? null) : null,
    thicknessMm: has ? t : null,
    measureMm: has ? t + s.startMm : null,
    cutDepthMm: has && kind === 'cut' ? s.layers.minLayerMm - t : null,
    plan,
  };
}
