/** Unidades e arredondamento: uma definição só para os números fecharem entre as telas. */
export const MM2_TO_M2 = 1e-6;
export const MM3_TO_M3 = 1e-9;
/** Limite de coordenada aceito em desenhos e no modelo, em mm. */
export const MAX_COORD_MM = 1_000_000;

export const roundTo = (v: number, digits: number): number => {
  const k = 10 ** digits;
  return Math.round(v * k) / k;
};
/** Milésimo (mm com 3 casas): posições e distâncias calculadas. */
export const round3 = (v: number): number => roundTo(v, 3);
/** Área de mm² para m², ao centésimo. */
export const m2Rounded = (mm2: number): number => Math.round(mm2 * MM2_TO_M2 * 100) / 100;
