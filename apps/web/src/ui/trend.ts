/**
 * Tendência de um índice entre a medição e o estado atual: melhorou (verde), piorou (vermelho) ou igual.
 * O sentido bom de cada índice é do domínio: menos espessura média e menos argamassa são melhores; menos
 * corte, menos tela e menos fora do admissível são melhores; mais camada única é melhor.
 */
export type Better = 'lower' | 'higher';
export type Trend = 'good' | 'bad' | 'same';

/** Casas decimais em que a diferença é lida: abaixo disso é "igual" (ruído de arredondamento). */
export function trendOf(better: Better, before: number, after: number, decimals: number): Trend {
  const f = 10 ** decimals;
  const diff = Math.round((after - before) * f) / f;
  if (!Number.isFinite(diff) || diff === 0) return 'same';
  return diff < 0 === (better === 'lower') ? 'good' : 'bad';
}

/** Diferença arredondada a `decimals` casas (sem −0). */
export function roundedDiff(before: number, after: number, decimals: number): number {
  const f = 10 ** decimals;
  const diff = Math.round((after - before) * f) / f;
  return diff === 0 ? 0 : diff;
}
