/**
 * Taliscas (referências de espessura), PROMPT-APP §4.4: quantidade pela regra de distância máxima
 * do perfil. Premissa (a confirmar com o dono): cada arame é uma coluna de taliscas; entre dois
 * arames cuja distância passa do máximo horizontal entram colunas intermediárias (sem arame) para
 * que nenhum vão fique acima do máximo; em cada coluna, uma talisca na base e outras a cada
 * `taliscaVMm` no máximo, até o topo da fachada. Distâncias exatas no máximo não pedem talisca extra.
 */
import type { Facade } from './model';
import type { Profile } from './profile';
import { sortedWires } from './project';

export interface TaliscaCount {
  /** Colunas: arames mais as intermediárias exigidas pela distância horizontal máxima. */
  columns: number;
  /** Colunas intermediárias (sem arame) acrescentadas. */
  extraColumns: number;
  /** Taliscas por coluna: da base ao topo, a cada `taliscaVMm` no máximo. */
  perColumn: number;
  total: number;
}

const EPS = 1e-9;

/** Número de segmentos para cobrir `length` com passo máximo `max` (0 se nada a cobrir). */
const segments = (length: number, max: number) => (length <= 0 ? 0 : Math.ceil(length / max - EPS));

export function taliscaCount(f: Facade, profile: Pick<Profile, 'referencias'>): TaliscaCount {
  const wires = sortedWires(f);
  const { taliscaHMm, taliscaVMm } = profile.referencias;
  const top = f.pavimentos.reduce((m, p) => Math.max(m, p.cotaMm + p.alturaMm), 0);
  if (wires.length === 0 || top <= 0)
    return { columns: 0, extraColumns: 0, perColumn: 0, total: 0 };
  let extra = 0;
  for (let i = 1; i < wires.length; i++) {
    extra += Math.max(0, segments(wires[i]!.xMm - wires[i - 1]!.xMm, taliscaHMm) - 1);
  }
  const perColumn = segments(top, taliscaVMm) + 1;
  const columns = wires.length + extra;
  return { columns, extraColumns: extra, perColumn, total: columns * perColumn };
}
