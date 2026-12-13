/**
 * Pontos de medição (ADR 0021): cada fachada tem de 1 a 8 pontos nomeados, com a cota (mm) acima do
 * piso do pavimento onde se mede. `alturaMm: null` é o modo legado (projetos antigos): o ponto fica
 * no centro do pavimento, como antes. Lógica pura; é o único lugar que decide altura, aplicabilidade
 * e zona de cada ponto.
 */
import type { Floor, MeasurementPoint } from './model';

export const MAX_MEASUREMENT_POINTS = 8;
/** Ids dos pontos que existiam antes do ADR 0021 (a chave do ponto no arquivo não muda). */
export const LEGACY_WALL_ID = 'alvenaria';
export const LEGACY_STRUCTURE_ID = 'estrutura';

/** Ponto único do modo legado (valor padrão de projeto sem `pontosMedicao`). */
export const legacyPoints = (): MeasurementPoint[] => [
  { id: LEGACY_WALL_ID, nome: 'Alvenaria', alturaMm: null },
];

export const isLegacy = (pts: readonly MeasurementPoint[]): boolean =>
  pts.some((p) => p.alturaMm === null);

/** O ponto se aplica ao pavimento: a cota cabe na altura dele (igual à altura: aplica). */
export function appliesTo(floor: Pick<Floor, 'alturaMm'>, pm: MeasurementPoint): boolean {
  return pm.alturaMm === null || pm.alturaMm <= floor.alturaMm;
}

/**
 * Pontos que o levantamento colhe (planilha, formulário, grade): todos no modo numérico; no legado,
 * só a alvenaria (ADR 0016; `estrutura` só existe para ler projetos antigos).
 */
export function surveyPoints(pts: readonly MeasurementPoint[]): MeasurementPoint[] {
  return isLegacy(pts) ? pts.filter((p) => p.id !== LEGACY_STRUCTURE_ID) : [...pts];
}

/** Pontos colhidos no pavimento: os do levantamento a que o pavimento se aplica. */
export function surveyPointsFor(
  pts: readonly MeasurementPoint[],
  floor: Pick<Floor, 'alturaMm'>,
): MeasurementPoint[] {
  return surveyPoints(pts).filter((p) => appliesTo(floor, p));
}

/** Pontos aplicáveis ao pavimento, do mais baixo para o mais alto (legado: na ordem da lista). */
export function applicablePoints(
  pts: readonly MeasurementPoint[],
  floor: Pick<Floor, 'alturaMm'>,
): MeasurementPoint[] {
  return pts
    .filter((p) => appliesTo(floor, p))
    .sort((a, b) => (a.alturaMm ?? 0) - (b.alturaMm ?? 0));
}

/**
 * Altura (mm, da base da fachada) do ponto no pavimento. Numérico: cota do piso + cota do ponto.
 * Legado: faixa de estrutura embaixo, alvenaria no centro do que sobra (ADR 0006).
 */
export function pointHeightMm(
  floor: Pick<Floor, 'cotaMm' | 'alturaMm'>,
  pm: MeasurementPoint,
  bandMm = 0,
): number {
  if (pm.alturaMm !== null) return floor.cotaMm + pm.alturaMm;
  const b = Math.min(bandMm, floor.alturaMm);
  return pm.id === LEGACY_STRUCTURE_ID
    ? floor.cotaMm + b / 2
    : floor.cotaMm + (b + floor.alturaMm) / 2;
}

/**
 * Limites (mm, da base da fachada) entre as zonas de pontos vizinhos do pavimento: o ponto médio
 * entre as cotas (1400 e 2500 dão 1950). Só no modo numérico; a linha no limite é da zona de cima.
 */
export function zoneEdgesMm(
  floor: Pick<Floor, 'cotaMm' | 'alturaMm'>,
  pts: readonly MeasurementPoint[],
): number[] {
  const list = applicablePoints(pts, floor);
  const edges: number[] = [];
  for (let i = 0; i + 1 < list.length; i++) {
    edges.push(floor.cotaMm + (list[i]!.alturaMm! + list[i + 1]!.alturaMm!) / 2);
  }
  return edges;
}

/** Nome do ponto de medição pelo id (o próprio id se não existir: nunca quebra a tela). */
export function pointName(pts: readonly MeasurementPoint[], id: string): string {
  return pts.find((p) => p.id === id)?.nome ?? id;
}

/** Pontos de uma fachada nova a partir do padrão do perfil, com ids de `newId`. */
export function defaultPoints(
  padrao: ReadonlyArray<{ nome: string; alturaMm: number }>,
  newId: () => string,
): MeasurementPoint[] {
  return padrao.slice(0, MAX_MEASUREMENT_POINTS).map((p) => ({
    id: newId(),
    nome: p.nome,
    alturaMm: p.alturaMm,
  }));
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Migra um projeto do formato 1 (sem `pontosMedicao`) para o 2, ANTES do esquema. Sem faixa de
 * estrutura no perfil e sem medida de estrutura: 1 ponto legado. Com faixa ou com medida de
 * estrutura: 2 pontos legados, e o cálculo antigo continua exato. Fachada que já traz
 * `pontosMedicao` não é tocada. Devolve cópia rasa dos níveis alterados; o bruto não é reaproveitado.
 */
export function migrateProject(raw: unknown): unknown {
  if (!isObject(raw) || !Array.isArray(raw.fachadas)) return raw;
  const perfil = isObject(raw.perfil) ? raw.perfil : {};
  const lev = isObject(perfil.levantamento) ? perfil.levantamento : {};
  const hasBand = typeof lev.faixaEstruturaMm === 'number' && lev.faixaEstruturaMm > 0;
  const fachadas = raw.fachadas.map((f: unknown) => {
    if (!isObject(f) || 'pontosMedicao' in f) return f;
    const pontos = Array.isArray(f.pontos) ? f.pontos : [];
    const hasStructure = pontos.some((p) => isObject(p) && p.base === LEGACY_STRUCTURE_ID);
    const pm: MeasurementPoint[] = legacyPoints();
    if (hasBand || hasStructure) {
      pm.push({ id: LEGACY_STRUCTURE_ID, nome: 'Estrutura', alturaMm: null });
    }
    return { ...f, pontosMedicao: pm };
  });
  return { ...raw, fachadas };
}
