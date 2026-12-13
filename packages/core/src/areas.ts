/**
 * Áreas de decisão (ADR 0008): regiões automáticas da classificação, simplificadas em retângulos, e
 * as operações sobre as áreas desenhadas. As desenhadas passam pelo esquema do modelo ao gravar.
 */
import type { Area, AreaType, Facade } from './model';
import { m2Rounded } from './units';
import { columns, KIND, rows, type Surface } from './surface';

/** Região automática: retângulo de uma classe (m² já em área própria). */
export interface AutoArea {
  tipo: AreaType;
  poligono: Array<{ xMm: number; yMm: number }>;
  areaM2: number;
}

export interface AutoAreas {
  areas: AutoArea[];
  /** Havia mais regiões que o teto: só as maiores foram mantidas. */
  truncated: boolean;
}

/** Teto de regiões automáticas (simplificação; não é parâmetro técnico). */
export const MAX_AUTO_AREAS = 2_000;

const TYPE_OF_KIND: Partial<Record<number, AreaType>> = {
  [KIND.cut]: 'corte',
  [KIND.single]: 'cheia',
  [KIND.mesh]: 'tela',
};

interface Run {
  c0: number;
  c1: number;
  r0: number;
  r1: number;
  kind: number;
}

/** Corridas por linha, fundidas com a linha de cima quando têm o mesmo intervalo e a mesma classe. */
export function mergedRuns(
  kinds: Uint8Array,
  nx: number,
  nrows: number,
  wanted: (kind: number) => boolean,
): Run[] {
  const done: Run[] = [];
  let open = new Map<string, Run>();
  for (let r = 0; r < nrows; r++) {
    const next = new Map<string, Run>();
    let c = 0;
    while (c < nx) {
      const kind = kinds[r * nx + c]!;
      let e = c;
      while (e + 1 < nx && kinds[r * nx + e + 1] === kind) e++;
      if (wanted(kind)) {
        const key = `${kind}:${c}:${e}`;
        const above = open.get(key);
        if (above) {
          above.r1 = r;
          next.set(key, above);
          open.delete(key);
        } else next.set(key, { c0: c, c1: e, r0: r, r1: r, kind });
      }
      c = e + 1;
    }
    done.push(...open.values());
    open = next;
  }
  return [...done, ...open.values()];
}

/** Retângulo de uma corrida, em mm, e sua área em m² (ao centésimo). */
export function runRect(s: Pick<Surface, 'xs' | 'ys'>, run: Run) {
  const x0 = s.xs[run.c0]!;
  const x1 = s.xs[run.c1 + 1]!;
  const y0 = s.ys[run.r0]!;
  const y1 = s.ys[run.r1 + 1]!;
  return {
    poligono: [
      { xMm: x0, yMm: y0 },
      { xMm: x1, yMm: y0 },
      { xMm: x1, yMm: y1 },
      { xMm: x0, yMm: y1 },
    ],
    areaM2: m2Rounded((x1 - x0) * (y1 - y0)),
  };
}

export function autoAreas(s: Surface): AutoAreas {
  const runs = mergedRuns(s.kind, columns(s), rows(s), (k) => TYPE_OF_KIND[k] !== undefined);
  const all = runs.map((run): AutoArea => ({ tipo: TYPE_OF_KIND[run.kind]!, ...runRect(s, run) }));
  all.sort((a, b) => b.areaM2 - a.areaM2);
  return { areas: all.slice(0, MAX_AUTO_AREAS), truncated: all.length > MAX_AUTO_AREAS };
}

/** Área aceita da classificação: vira área editável da fachada. */
export function acceptAuto(f: Facade, auto: AutoArea, id: string): Facade {
  const nome = `${auto.tipo === 'corte' ? 'Corte' : auto.tipo === 'cheia' ? 'Cheia' : 'Tela'} ${f.areas.length + 1}`;
  const area: Area = {
    id,
    nome,
    tipo: auto.tipo,
    origem: 'automatica',
    travado: false,
    poligono: auto.poligono,
  };
  return { ...f, areas: [...f.areas, area] };
}

/** Troca uma área (por id). Área travada não muda: só pode ser destravada (o resto da troca é ignorado). */
export function putArea(f: Facade, area: Area): Facade {
  return {
    ...f,
    areas: f.areas.map((a) => {
      if (a.id !== area.id) return a;
      return a.travado ? { ...a, travado: area.travado } : area;
    }),
  };
}

/** Remove a área, se não estiver travada. */
export function removeArea(f: Facade, areaId: string): Facade {
  return { ...f, areas: f.areas.filter((a) => a.id !== areaId || a.travado) };
}
