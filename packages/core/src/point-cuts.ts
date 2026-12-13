/**
 * Corte por ponto (ADR 0028): o engenheiro decide, ponto a ponto, quanto cortar da base nas
 * protuberâncias. Cortar `c` afasta o substrato do arame: `m' = m + c` (ADR 0023, `distanceAfterCutMm`).
 * O plano de acabamento (Δ) não muda; a espessura no ponto e em volta sobe. Lógica pura.
 */
import { decisionKey } from './decision';
import type { Facade } from './model';

export interface PointCut {
  arameId: string;
  pavimentoId: string;
  base: string;
  /** Profundidade do corte (mm, > 0). */
  cortesMm: number;
}

/** Corte válido: número finito e positivo; zero, negativo e `NaN` não cortam nada. */
const valid = (c: PointCut): boolean => Number.isFinite(c.cortesMm) && c.cortesMm > 0;

/**
 * A fachada depois dos cortes por ponto: a medida de cada ponto cortado vai de `m` a `m + c`. Pontos sem
 * medida ficam como estão. Um corte repetido para o mesmo ponto vale o último. `skipKey` (o ponto crítico,
 * cujo corte já entra no Δ) é ignorado, para não contar o corte duas vezes.
 */
export function applyPointCuts(
  f: Facade,
  cuts: readonly PointCut[],
  skipKey?: string | null,
): Facade {
  const byKey = new Map<string, number>();
  for (const c of cuts) {
    const key = decisionKey(c);
    if (valid(c) && key !== skipKey) byKey.set(key, c.cortesMm);
  }
  if (byKey.size === 0) return f;
  return {
    ...f,
    pontos: f.pontos.map((p) => {
      const cut = byKey.get(decisionKey(p));
      return cut === undefined || p.medidaMm === null ? p : { ...p, medidaMm: p.medidaMm + cut };
    }),
  };
}

/** Confere o corte digitado (mm) contra o intervalo do perfil; devolve o texto do erro, ou null se vale. */
export function checkPointCut(cutMm: number, maxMm: number): string | null {
  if (!Number.isFinite(cutMm)) return 'Digite um número, por exemplo 30.';
  if (cutMm < 0) return 'O corte não pode ser negativo.';
  if (cutMm > maxMm) return 'O corte passa do intervalo permitido pelo perfil.';
  return null;
}
