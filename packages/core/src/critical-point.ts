/**
 * Ponto crítico (ADR 0017): o engenheiro escolhe o ponto medido mais saliente, decide o corte `c` ali e
 * a espessura mínima `e_min` que quer nele; o plano de acabamento sai daí: `Δ = e_min − t_p − c`, e o resto
 * da fachada herda `t' = t + Δ` (a mesma regra do ajuste e do cenário). Lógica pura.
 */
import type { Base, Facade } from './model';
import type { Profile } from './profile';
import { startOffsetMm } from './project';
import { cutDepthMm, thicknessMm } from './thickness';
import { roundTo } from './units';

/** Sobra de arredondamento do Δ (0,1 mm) tolerada ao comparar o corte do ponto com o quantificado. */
const ROUNDING_TOLERANCE_MM = 0.05 + 1e-9;

export interface CriticalInput {
  /** Espessura no ponto crítico no levantamento (Δ = 0): `t_p = m_p − d₀`. Pode ser negativa. */
  tPointMm: number;
  /** Corte decidido no ponto (mm, ≥ 0). */
  cutMm: number;
  /** Espessura mínima que o usuário quer no ponto (mm, > 0 e ≤ total máxima do perfil). */
  eMinMm: number;
  /** Total máximo do perfil: define o intervalo do Δ (`±`), como o ajuste livre. */
  maxTotalMm: number;
  /** Ajuste do pavimento do ponto no cenário (ADR 0009); entra na conta. Padrão 0. */
  floorAdjustMm?: number;
}

export type CriticalDelta = { ok: true; deltaMm: number } | { ok: false; erro: string };

const bad = (x: number) => !Number.isFinite(x);

/** `Δ` da fachada que leva o ponto a `e_min` depois do corte; recusa (sem limitar) se passar do intervalo. */
export function criticalDelta(i: CriticalInput): CriticalDelta {
  const floor = i.floorAdjustMm ?? 0;
  if ([i.tPointMm, i.cutMm, i.eMinMm, i.maxTotalMm, floor].some(bad))
    return { ok: false, erro: 'Os valores precisam ser números finitos.' };
  if (i.cutMm < 0) return { ok: false, erro: 'O corte não pode ser negativo.' };
  if (!(i.eMinMm > 0 && i.eMinMm <= i.maxTotalMm))
    return { ok: false, erro: 'A espessura mínima precisa ser maior que zero e caber no total.' };
  const raw = roundTo(i.eMinMm - i.tPointMm - i.cutMm - floor, 1);
  const deltaMm = raw === 0 ? 0 : raw; // nunca -0
  if (Math.abs(deltaMm) > i.maxTotalMm)
    return { ok: false, erro: 'O ajuste resultante passa do intervalo permitido pelo perfil.' };
  return { ok: true, deltaMm };
}

export interface CriticalCheck {
  /** Corte que a classificação quantifica no ponto depois do ajuste (`mínimo da camada − t'`). */
  quantifiedCutMm: number;
  /** `e_min` abaixo do mínimo da camada do perfil: o ponto ficaria abaixo do que o perfil admite. */
  belowProfileMin: boolean;
  /** O corte decidido e o quantificado não coincidem (típico de `e_min` acima do mínimo do perfil). */
  diverges: boolean;
}

/** Confere o corte decidido contra o que o motor quantifica no ponto; a tela mostra, nunca esconde. */
export function checkCritical(i: CriticalInput, minLayerMm: number): CriticalCheck {
  const after = i.eMinMm - i.cutMm; // espessura do ponto no plano novo, antes do corte
  const quantifiedCutMm = cutDepthMm(after, minLayerMm);
  return {
    quantifiedCutMm,
    belowProfileMin: i.eMinMm < minLayerMm,
    diverges: Math.abs(quantifiedCutMm - i.cutMm) > ROUNDING_TOLERANCE_MM,
  };
}

export interface MeasuredPoint {
  arameId: string;
  pavimentoId: string;
  base: Base;
  xMm: number;
  cotaMm: number;
  /** Altura (mm) em que o ponto é medido na fachada: o centro da faixa da base dentro do pavimento. */
  yMm: number;
  medidaMm: number;
  /** `t = m − d₀` no levantamento (a única função que a profundidade de saque vai alterar). */
  tMm: number;
}

/** Espessura candidata de um ponto medido; isolada para o plano do saque (ADR 0018) entrar aqui. */
export const candidateThickness = (medidaMm: number, partidaMm: number): number =>
  thicknessMm(medidaMm, partidaMm);

/** Altura do ponto no pavimento: estrutura na faixa de baixo, alvenaria no resto (como a superfície). */
function nodeHeightMm(fl: { cotaMm: number; alturaMm: number }, band: number, base: Base): number {
  const b = Math.min(band, fl.alturaMm);
  return base === 'estrutura' ? fl.cotaMm + b / 2 : fl.cotaMm + (b + fl.alturaMm) / 2;
}

/** Pontos com medida, com posição (x do arame, cota do pavimento) e espessura. Dados órfãos ficam fora. */
export function measuredPoints(f: Facade, profile: Profile): MeasuredPoint[] {
  const d0 = startOffsetMm(f, profile);
  const band = profile.levantamento.faixaEstruturaMm ?? 0;
  const wires = new Map(f.arames.map((w) => [w.id, w]));
  const floors = new Map(f.pavimentos.map((p) => [p.id, p]));
  const out: MeasuredPoint[] = [];
  for (const p of f.pontos) {
    const w = wires.get(p.arameId);
    const fl = floors.get(p.pavimentoId);
    if (p.medidaMm === null || !w || !fl || bad(p.medidaMm)) continue;
    out.push({
      arameId: p.arameId,
      pavimentoId: p.pavimentoId,
      base: p.base,
      xMm: w.xMm,
      cotaMm: fl.cotaMm,
      yMm: nodeHeightMm(fl, band, p.base),
      medidaMm: p.medidaMm,
      tMm: candidateThickness(p.medidaMm, d0),
    });
  }
  return out;
}

const byPosition = (a: MeasuredPoint, b: MeasuredPoint) =>
  a.xMm - b.xMm || a.cotaMm - b.cotaMm || a.base.localeCompare(b.base);

/** Ponto medido de menor `t` (o mais saliente); empate: menor x, depois menor cota. Sem medida: `null`. */
export function findProminentPoint(f: Facade, profile: Profile): MeasuredPoint | null {
  const all = measuredPoints(f, profile);
  if (all.length === 0) return null;
  return all.reduce((best, p) =>
    p.tMm < best.tMm || (p.tMm === best.tMm && byPosition(p, best) < 0) ? p : best,
  );
}

/**
 * Ponto medido mais próximo de um clique em (x, y) do mapa: o ponto crítico é sempre medido (ADR 0017).
 * Distância: x do arame e faixa do pavimento (0 dentro dele); empate: menor `t`, depois menor x e cota.
 */
export function nearestMeasuredPoint(
  f: Facade,
  profile: Profile,
  xMm: number,
  yMm: number,
): MeasuredPoint | null {
  if (bad(xMm) || bad(yMm)) return null;
  const heights = new Map(f.pavimentos.map((p) => [p.id, p.alturaMm]));
  const dist = (p: MeasuredPoint) => {
    const h = heights.get(p.pavimentoId) ?? 0;
    const dy = yMm < p.cotaMm ? p.cotaMm - yMm : yMm > p.cotaMm + h ? yMm - p.cotaMm - h : 0;
    return (p.xMm - xMm) ** 2 + dy ** 2;
  };
  let best: MeasuredPoint | null = null;
  for (const p of measuredPoints(f, profile)) {
    if (best === null) best = p;
    else {
      const d = dist(p) - dist(best);
      if (
        d < 0 ||
        (d === 0 && (p.tMm < best.tMm || (p.tMm === best.tMm && byPosition(p, best) < 0)))
      )
        best = p;
    }
  }
  return best;
}
