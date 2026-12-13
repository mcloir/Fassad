import { useMemo } from 'react';
import {
  buildSurface,
  facadeCellCap,
  facadeQuantities,
  meshQuantity,
  sliceFacade,
  SurfaceBudgetError,
  thicknessStats,
  type Facade,
  type FacadeQuantities,
  type MeshQuantity,
  type Project,
  type Surface,
  type ThicknessStats,
} from '@fassad/core';

export type Built =
  | { surface: Surface; q: FacadeQuantities; mesh: MeshQuantity; stats: ThicknessStats }
  | { error: string };

/**
 * Superfície e quantitativos de uma fachada, com o teto de células dividido entre as fachadas do
 * projeto (mapa e quantitativos usam o mesmo, então os números são iguais). Projeto complexo demais
 * vira mensagem, não travamento.
 */
function calc(project: Project, facade: Facade): Built {
  try {
    const surface = buildSurface(facade, project.perfil, facadeCellCap(project.fachadas.length));
    return {
      surface,
      q: facadeQuantities(facade, surface),
      mesh: meshQuantity(facade, surface, project.perfil),
      stats: thicknessStats(surface),
    };
  } catch (e) {
    if (e instanceof SurfaceBudgetError) return { error: e.message };
    throw e;
  }
}

/** Recalculado só quando o projeto muda. */
export function useFacadeSurface(
  project: Project | null,
  facade: Facade | undefined,
): Built | null {
  return useMemo(() => (project && facade ? calc(project, facade) : null), [project, facade]);
}

/** A fachada com um ajuste de espessura (Δ, mm) somado às medidas; sem ajuste devolve a base. */
export function useSlicedSurface(
  project: Project,
  facade: Facade,
  base: Extract<Built, { surface: Surface }>,
  deltaMm: number,
): Extract<Built, { surface: Surface }> {
  return useMemo(() => {
    if (deltaMm === 0) return base;
    const f = sliceFacade(facade, deltaMm);
    const surface = buildSurface(f, project.perfil, facadeCellCap(project.fachadas.length));
    return {
      surface,
      q: facadeQuantities(f, surface),
      mesh: meshQuantity(f, surface, project.perfil),
      stats: thicknessStats(surface),
    };
  }, [project, facade, base, deltaMm]);
}

/** Quantitativos de todas as fachadas; `failed` lista as que passaram do orçamento de cálculo. */
export function useAllQuantities(project: Project | null): {
  list: FacadeQuantities[];
  meshes: Map<string, MeshQuantity>;
  stats: Map<string, ThicknessStats>;
  failed: string[];
} {
  return useMemo(() => {
    const list: FacadeQuantities[] = [];
    const meshes = new Map<string, MeshQuantity>();
    const stats = new Map<string, ThicknessStats>();
    const failed: string[] = [];
    for (const f of project?.fachadas ?? []) {
      const built = calc(project!, f);
      if ('error' in built) failed.push(f.nome);
      else {
        list.push(built.q);
        meshes.set(f.id, built.mesh);
        stats.set(f.id, built.stats);
      }
    }
    return { list, meshes, stats, failed };
  }, [project]);
}
