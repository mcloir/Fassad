/** Dimensões da caixa envolvente da malha (mm), para o usuário conferir a unidade escolhida (ADR 0026). */
import type { Mesh } from './obj';

export interface MeshSize {
  /** Extensão em x, y e z, em mm. */
  x: number;
  y: number;
  z: number;
}

/**
 * Faixa plausível da maior dimensão de um modelo de edifício, em mm. Constante de sanidade para avisar
 * erro de unidade (por exemplo, polegadas lidas como metros); não é parâmetro técnico nem normativo.
 */
export const PLAUSIBLE_MAX_DIMENSION_MM = { min: 1_000, max: 500_000 } as const;

export function meshSize(mesh: Mesh): MeshSize {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.vertices.length; i++) {
    const axis = i % 3;
    const v = mesh.vertices[i] ?? 0;
    if (v < (lo[axis] ?? 0)) lo[axis] = v;
    if (v > (hi[axis] ?? 0)) hi[axis] = v;
  }
  const ext = (a: number) => Math.max(0, (hi[a] ?? 0) - (lo[a] ?? 0));
  return { x: ext(0), y: ext(1), z: ext(2) };
}

/** `false` quando a maior dimensão está fora da faixa plausível: a tela avisa, o usuário decide. */
export function isPlausibleSize(size: MeshSize): boolean {
  const biggest = Math.max(size.x, size.y, size.z);
  return biggest >= PLAUSIBLE_MAX_DIMENSION_MM.min && biggest <= PLAUSIBLE_MAX_DIMENSION_MM.max;
}
