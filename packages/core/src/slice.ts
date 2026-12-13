/**
 * Ajuste de espessura ("slicer", PROMPT-APP §6) e média do revestimento. Lógica pura: o ajuste é um
 * Δ uniforme sobre as medidas (`t' = t + Δ`, como o do cenário), mas sem trocar as áreas desenhadas;
 * serve para ver, em tempo real, o efeito de mais ou menos revestimento sem criar cenário.
 */
import type { Facade } from './model';
import { MM2_TO_M2, roundTo } from './units';
import { cellArea, columns, KIND, rows, type Surface } from './surface';

/** A fachada com todas as medidas deslocadas em `deltaMm`; áreas e demais dados ficam como estão. */
export function sliceFacade(f: Facade, deltaMm: number): Facade {
  if (!Number.isFinite(deltaMm)) throw new RangeError('O ajuste precisa ser um número finito.');
  if (deltaMm === 0) return f;
  return {
    ...f,
    pontos: f.pontos.map((p) =>
      p.medidaMm === null ? p : { ...p, medidaMm: p.medidaMm + deltaMm },
    ),
  };
}

/** Intervalo do ajuste: de `-totalMaximaMm` a `+totalMaximaMm` do perfil (nunca um valor fixo). */
export const sliceRange = (maxTotalMm: number): [number, number] => [-maxTotalMm, maxTotalMm];

/** Leva o ajuste digitado ao intervalo permitido (arredondado a 0,1 mm). */
export const clampSlice = (deltaMm: number, maxTotalMm: number): number =>
  roundTo(Math.min(maxTotalMm, Math.max(-maxTotalMm, deltaMm)), 1);

export interface ThicknessStats {
  /** Área com espessura (m²): revestível e com dado, sem vãos. */
  areaM2: number;
  /** Espessura média ponderada pela área (mm); null sem nenhuma célula com dado. */
  meanMm: number | null;
  floors: Array<{ floorId: string; name: string; areaM2: number; meanMm: number | null }>;
}

interface Acc {
  area: number;
  sum: number;
}

const mean = (a: Acc) => (a.area > 0 ? roundTo(a.sum / a.area, 1) : null);

/** Espessura média do revestimento da fachada e de cada pavimento (média ponderada pela área). */
export function thicknessStats(s: Surface): ThicknessStats {
  const total: Acc = { area: 0, sum: 0 };
  const per: Acc[] = s.floors.map(() => ({ area: 0, sum: 0 }));
  const nx = columns(s);
  for (let r = 0; r < rows(s); r++) {
    const k = s.rowFloor[r]!;
    for (let c = 0; c < nx; c++) {
      const i = r * nx + c;
      const t = s.t[i]!;
      if (s.kind[i] === KIND.opening || s.kind[i] === KIND.noData || !Number.isFinite(t)) continue;
      const a = cellArea(s, r, c);
      total.area += a;
      total.sum += t * a;
      if (k >= 0) {
        per[k]!.area += a;
        per[k]!.sum += t * a;
      }
    }
  }
  return {
    areaM2: roundTo(total.area * MM2_TO_M2, 2),
    meanMm: mean(total),
    floors: s.floors.map((f, k) => ({
      floorId: f.id,
      name: f.nome,
      areaM2: roundTo(per[k]!.area * MM2_TO_M2, 2),
      meanMm: mean(per[k]!),
    })),
  };
}

/** Média de várias fachadas, ponderada pela área de cada uma (média do projeto). */
export function combineMeans(list: ReadonlyArray<Pick<ThicknessStats, 'areaM2' | 'meanMm'>>) {
  let area = 0;
  let sum = 0;
  for (const x of list)
    if (x.meanMm !== null && x.areaM2 > 0) {
      area += x.areaM2;
      sum += x.meanMm * x.areaM2;
    }
  return { areaM2: roundTo(area, 2), meanMm: area > 0 ? roundTo(sum / area, 1) : null };
}
