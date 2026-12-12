import { useMemo } from 'react';
import {
  buildSurface,
  facadeCellCap,
  facadeQuantities,
  meshQuantity,
  SurfaceBudgetError,
  type Facade,
  type FacadeQuantities,
  type MeshQuantity,
  type Project,
  type Surface,
} from '@fassad/core';

export type Built =
  { surface: Surface; q: FacadeQuantities; mesh: MeshQuantity } | { error: string };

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

/** Quantitativos de todas as fachadas; `failed` lista as que passaram do orçamento de cálculo. */
export function useAllQuantities(project: Project | null): {
  list: FacadeQuantities[];
  meshes: Map<string, MeshQuantity>;
  failed: string[];
} {
  return useMemo(() => {
    const list: FacadeQuantities[] = [];
    const meshes = new Map<string, MeshQuantity>();
    const failed: string[] = [];
    for (const f of project?.fachadas ?? []) {
      const built = calc(project!, f);
      if ('error' in built) failed.push(f.nome);
      else {
        list.push(built.q);
        meshes.set(f.id, built.mesh);
      }
    }
    return { list, meshes, failed };
  }, [project]);
}
