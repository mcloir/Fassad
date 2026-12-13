/**
 * Espessura do revestimento e sua classificação. Lógica pura: sem DOM, arquivo nem rede.
 * Medidas em milímetros. Os limites NUNCA são fixos aqui: vêm do perfil de parâmetros.
 */

export interface ThicknessParams {
  /** Espessura mínima de uma camada de argamassa. */
  minLayerMm: number;
  /** Espessura máxima de uma camada; acima dela são necessárias duas camadas com tela de reforço. */
  maxLayerMm: number;
  /** Espessura total máxima admissível; acima dela, só com decisão do projetista. */
  maxTotalMm: number;
}

export type ThicknessClass = 'cut' | 'single-layer' | 'layers-with-mesh' | 'out-of-range';

function assertFinite(value: number, name: string) {
  if (!Number.isFinite(value)) throw new RangeError(`${name} precisa ser um número finito`);
}

/**
 * Espessura disponível no ponto: `t = m − d₀`, em que `m` é a distância medida do arame de prumo
 * até o substrato e `d₀` é o valor de partida (distância do arame guia à referência, o ponto conhecido
 * da fachada; ADR 0023).
 */
export function thicknessMm(measuredMm: number, startOffsetMm: number): number {
  assertFinite(measuredMm, 'medida');
  assertFinite(startOffsetMm, 'valor de partida');
  return measuredMm - startOffsetMm;
}

/**
 * Quanto é preciso remover da base (corte ou desbaste) para o ponto chegar à espessura mínima de
 * uma camada, mantido o plano de acabamento: `mínimo − t` quando `t < mínimo`, senão 0.
 * Com `t` negativo, a base avança além da face de acabamento e o corte inclui esse avanço.
 */
export function cutDepthMm(thickness: number, minLayerMm: number): number {
  assertFinite(thickness, 'espessura');
  assertFinite(minLayerMm, 'mínimo da camada');
  return thickness < minLayerMm ? minLayerMm - thickness : 0;
}

/** Ação de projeto para uma espessura, segundo os parâmetros (limites inclusivos no teto). */
export function classifyThickness(thickness: number, params: ThicknessParams): ThicknessClass {
  assertFinite(thickness, 'espessura');
  const { minLayerMm, maxLayerMm, maxTotalMm } = params;
  if (!(0 < minLayerMm && minLayerMm <= maxLayerMm && maxLayerMm <= maxTotalMm)) {
    throw new RangeError(
      'parâmetros inválidos: exige 0 < mínimo ≤ máximo da camada ≤ máximo total',
    );
  }
  if (thickness < minLayerMm) return 'cut';
  if (thickness <= maxLayerMm) return 'single-layer';
  if (thickness <= maxTotalMm) return 'layers-with-mesh';
  return 'out-of-range';
}
