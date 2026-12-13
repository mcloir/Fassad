/**
 * Plano de acabamento medido a partir do arame guia (ADR 0023). Lógica pura, em milímetros.
 *
 * O arame guia fica a `d₀` da referência (cabeça ou base da fachada). A equipe mede `m`, a distância do
 * arame ao substrato: `m < d₀` é saliência, `m > d₀` é reentrância. O acabamento fica a `F` do arame
 * (`F = d₀ − Δ`) e a espessura de argamassa num ponto é `t' = m − F` (= `m − d₀ + Δ`).
 */

export type Relief = 'protrusion' | 'recess' | 'flush';

const finite = (x: number, name: string) => {
  if (!Number.isFinite(x)) throw new RangeError(`${name} precisa ser um número finito`);
};

/** Desvio em relação à referência: `m − d₀`. Negativo = saliência; positivo = reentrância. */
export function reliefDeviationMm(measuredMm: number, startOffsetMm: number): number {
  finite(measuredMm, 'medida');
  finite(startOffsetMm, 'valor de partida');
  return measuredMm - startOffsetMm;
}

/** Saliência, reentrância ou alinhado com a referência (igual a `d₀`). */
export function reliefKind(measuredMm: number, startOffsetMm: number): Relief {
  const dev = reliefDeviationMm(measuredMm, startOffsetMm);
  return dev < 0 ? 'protrusion' : dev > 0 ? 'recess' : 'flush';
}

/** Distância do arame ao plano de acabamento: `F = d₀ − Δ − ajuste do pavimento`. */
export function finishDistanceMm(
  startOffsetMm: number,
  deltaMm: number,
  floorAdjustMm = 0,
): number {
  finite(startOffsetMm, 'valor de partida');
  finite(deltaMm, 'ajuste');
  finite(floorAdjustMm, 'ajuste do pavimento');
  return startOffsetMm - deltaMm - floorAdjustMm;
}

/** Espessura de argamassa pelo arame: `t' = m − F`. */
export function mortarFromWireMm(measuredMm: number, finishMm: number): number {
  finite(measuredMm, 'medida');
  finite(finishMm, 'distância do acabamento');
  return measuredMm - finishMm;
}

/** Distância do arame ao substrato depois de cortar `c` no ponto: `m + c` (o corte afasta a base do arame). */
export function distanceAfterCutMm(measuredMm: number, cutMm: number): number {
  finite(measuredMm, 'medida');
  finite(cutMm, 'corte');
  if (cutMm < 0) throw new RangeError('O corte não pode ser negativo');
  return measuredMm + cutMm;
}
