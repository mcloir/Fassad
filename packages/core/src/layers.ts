/**
 * Composição das camadas de argamassa num ponto (PROMPT-APP §4.1). Lógica pura, medidas em mm.
 * Os limites vêm do perfil de parâmetros; nada é fixo aqui.
 */
import { classifyThickness, type ThicknessClass } from './thickness';
import type { Profile } from './profile';

export interface LayerParams {
  minLayerMm: number;
  maxLayerMm: number;
  maxTotalMm: number;
  /** Espessura alvo da camada final, a que leva a tela. */
  finalTargetMm: number;
}

export const layerParamsOf = (p: Profile): LayerParams => ({
  minLayerMm: p.camadas.minimaMm,
  maxLayerMm: p.camadas.maximaMm,
  maxTotalMm: p.camadas.totalMaximaMm,
  finalTargetMm: p.camadas.finalAlvoMm,
});

export interface LayerPlan {
  kind: ThicknessClass;
  /** Camadas de baixo para cima (cheia, final); vazio no corte e fora do admissível. */
  layersMm: number[];
  /** Há tela embutida na última camada. */
  mesh: boolean;
  /** Distância da tela até a face acabada: o meio da camada final. */
  meshFromFaceMm: number | null;
  /** `false` quando as camadas não cabem no mínimo e no máximo de uma camada: ponto sinalizado. */
  feasible: boolean;
}

/**
 * Plano de camadas para a espessura `t`: uma camada, ou cheia + final (final ≈ alvo do perfil) com
 * tela no meio da final. Se a cheia sair fora do mínimo e do máximo de uma camada, `feasible` é
 * falso e as camadas ficam como calculadas, para a tela mostrar o motivo.
 */
export function planLayers(t: number, p: LayerParams): LayerPlan {
  const kind = classifyThickness(t, {
    minLayerMm: p.minLayerMm,
    maxLayerMm: p.maxLayerMm,
    maxTotalMm: p.maxTotalMm,
  });
  if (kind === 'cut' || kind === 'out-of-range') {
    return { kind, layersMm: [], mesh: false, meshFromFaceMm: null, feasible: kind === 'cut' };
  }
  if (kind === 'single-layer') {
    return { kind, layersMm: [t], mesh: false, meshFromFaceMm: null, feasible: true };
  }
  const fill = t - p.finalTargetMm;
  return {
    kind,
    layersMm: [fill, p.finalTargetMm],
    mesh: true,
    meshFromFaceMm: p.finalTargetMm / 2,
    feasible: fill >= p.minLayerMm && fill <= p.maxLayerMm,
  };
}
