/** Aplicação das medidas da planilha e da grade ao projeto (sem leitura de arquivo). */
import { surveyPointsFor } from './measurement-points';
import type { Base, Facade, Project } from './model';

export interface PointKey {
  fachadaId: string;
  arameId: string;
  pavimentoId: string;
  base: Base;
}

export const pointKey = (k: PointKey) => `${k.fachadaId}:${k.pavimentoId}:${k.arameId}:${k.base}`;

export interface SurveyUpdate extends PointKey {
  medidaMm: number;
  /** null = manter a data existente. */
  data: string | null;
  /** null = manter a observação existente. */
  observacao: string | null;
}

/** Aplica as medidas aceitas (cria o ponto se não existir). Datas e observações vazias mantêm as atuais. */
export function applySurvey(
  project: Project,
  updates: readonly SurveyUpdate[],
  now: Date,
): Project {
  if (updates.length === 0) return project;
  const byFacade = new Map<string, SurveyUpdate[]>();
  for (const u of updates) {
    const list = byFacade.get(u.fachadaId);
    if (list) list.push(u);
    else byFacade.set(u.fachadaId, [u]);
  }
  return {
    ...project,
    atualizadoEm: now.toISOString(),
    fachadas: project.fachadas.map((f) => {
      const list = byFacade.get(f.id);
      return list ? applyToFacade(f, list) : f;
    }),
  };
}

/** Aplica as atualizações de uma fachada de uma vez: índice por chave e uma só cópia (linear). */
function applyToFacade(f: Facade, list: readonly SurveyUpdate[]): Facade {
  const pontos = [...f.pontos];
  const index = new Map<string, number>();
  pontos.forEach((pt, i) => index.set(pointKey({ ...pt, fachadaId: f.id }), i));
  for (const u of list) {
    const key = pointKey(u);
    const i = index.get(key);
    const old = i === undefined ? null : pontos[i]!;
    const point = {
      arameId: u.arameId,
      pavimentoId: u.pavimentoId,
      base: u.base,
      medidaMm: u.medidaMm,
      data: u.data ?? old?.data ?? null,
      observacao: u.observacao ?? old?.observacao ?? '',
    };
    if (i === undefined) index.set(key, pontos.push(point) - 1);
    else pontos[i] = point;
  }
  return { ...f, pontos };
}

/** Pontos arame × pavimento × ponto de medição sem medida (ausentes ou com medida vazia). */
export function missingPoints(project: Pick<Project, 'fachadas'>): number {
  let missing = 0;
  for (const f of project.fachadas) {
    const measured = new Set(
      f.pontos
        .filter((pt) => pt.medidaMm !== null)
        .map((pt) => pointKey({ ...pt, fachadaId: f.id })),
    );
    for (const wire of f.arames) {
      for (const floor of f.pavimentos) {
        for (const { id: base } of surveyPointsFor(f.pontosMedicao, floor)) {
          const key = pointKey({ fachadaId: f.id, arameId: wire.id, pavimentoId: floor.id, base });
          if (!measured.has(key)) missing++;
        }
      }
    }
  }
  return missing;
}

/**
 * Grava (ou apaga, com `null`) a medida de um ponto, como na grade de digitação. Medida nova recebe
 * a data do dia; apagar mantém o ponto com medida vazia (lacuna no mapa, nunca zero).
 */
export function setMeasure(
  f: Facade,
  key: Omit<PointKey, 'fachadaId'>,
  medidaMm: number | null,
  today: string,
): Facade {
  const i = f.pontos.findIndex(
    (pt) =>
      pt.arameId === key.arameId && pt.pavimentoId === key.pavimentoId && pt.base === key.base,
  );
  const old = i >= 0 ? f.pontos[i]! : null;
  if (!old && medidaMm === null) return f;
  const point = {
    arameId: key.arameId,
    pavimentoId: key.pavimentoId,
    base: key.base,
    medidaMm,
    data: medidaMm === null ? (old?.data ?? null) : today,
    observacao: old?.observacao ?? '',
  };
  const pontos = [...f.pontos];
  if (i >= 0) pontos[i] = point;
  else pontos.push(point);
  return { ...f, pontos };
}
