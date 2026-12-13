/**
 * Indicadores do painel do projeto (ADR 0020): progresso do levantamento e alertas tipados. Lógica
 * pura sobre números que o `core` já calcula (quantitativos, perfil); o texto em PT-BR fica na web.
 */
import { surveyPointsFor } from './measurement-points';
import type { Facade, Project } from './model';
import type { FacadeQuantities } from './quantities';

export interface FacadeProgress {
  facadeId: string;
  /** Pontos a medir (arame × pavimento × ponto de medição aplicável) e os já medidos. */
  total: number;
  measured: number;
}

export interface SurveyProgress {
  total: number;
  measured: number;
  /** Percentual inteiro para exibir; null sem pontos. 100 só quando tudo está medido. */
  percent: number | null;
  byFacade: FacadeProgress[];
}

/** Percentual inteiro arredondado, limitado a 99 até tudo estar medido: só `measured = total` mostra 100. */
export function percentDone(measured: number, total: number): number | null {
  if (total <= 0) return null;
  return measured >= total ? 100 : Math.min(99, Math.round((measured / total) * 100));
}

function facadeProgress(f: Facade): FacadeProgress {
  const have = new Set(
    f.pontos
      .filter((p) => p.medidaMm !== null)
      .map((p) => `${p.arameId}\u0000${p.pavimentoId}\u0000${p.base}`),
  );
  let total = 0;
  let measured = 0;
  for (const wire of f.arames) {
    for (const floor of f.pavimentos) {
      for (const pm of surveyPointsFor(f.pontosMedicao, floor)) {
        total++;
        if (have.has(`${wire.id}\u0000${floor.id}\u0000${pm.id}`)) measured++;
      }
    }
  }
  return { facadeId: f.id, total, measured };
}

/** Progresso do levantamento no projeto e em cada fachada (só pontos que o levantamento colhe). */
export function surveyProgress(project: Pick<Project, 'fachadas'>): SurveyProgress {
  const byFacade = project.fachadas.map(facadeProgress);
  const total = byFacade.reduce((n, f) => n + f.total, 0);
  const measured = byFacade.reduce((n, f) => n + f.measured, 0);
  return { total, measured, percent: percentDone(measured, total), byFacade };
}

export const ALERT_CODES = [
  'fora-do-admissivel',
  'tela-inviavel',
  'sem-dado',
  'malha-grosseira',
  'orcamento-estourado',
  'fachada-incompleta',
  'levantamento-incompleto',
] as const;
export type AlertCode = (typeof ALERT_CODES)[number];
export type AlertSeverity = 'alta' | 'media' | 'info';

export interface ProjectAlert {
  code: AlertCode;
  severity: AlertSeverity;
  facadeId: string | null;
  /** Área (m²) ou quantidade de pontos que motivou o alerta; null quando não se aplica. */
  value: number | null;
}

const SEVERITY: Record<AlertCode, AlertSeverity> = {
  'fora-do-admissivel': 'alta',
  'tela-inviavel': 'alta',
  'orcamento-estourado': 'alta',
  'sem-dado': 'media',
  'malha-grosseira': 'media',
  'fachada-incompleta': 'media',
  'levantamento-incompleto': 'info',
};
const RANK: Record<AlertSeverity, number> = { alta: 0, media: 1, info: 2 };

/**
 * Alertas do projeto: por fachada, na ordem da gravidade e depois das fachadas. `quantities` é
 * `null` para a fachada que passou do orçamento de cálculo. O limite é exato: área zero não alerta.
 */
export function projectAlerts(
  project: Pick<Project, 'fachadas' | 'perfil'>,
  quantities: ReadonlyMap<string, FacadeQuantities | null>,
): ProjectAlert[] {
  const out: ProjectAlert[] = [];
  const add = (code: AlertCode, facadeId: string | null, value: number | null) =>
    out.push({ code, severity: SEVERITY[code], facadeId, value });
  const progress = new Map(project.fachadas.map((f) => [f.id, facadeProgress(f)]));
  for (const f of project.fachadas) {
    if (f.arames.length < 2 || f.pavimentos.length === 0) {
      add('fachada-incompleta', f.id, null);
      continue;
    }
    const q = quantities.get(f.id);
    if (q === null) add('orcamento-estourado', f.id, null);
    else if (q) {
      if (q.outM2 > 0) add('fora-do-admissivel', f.id, q.outM2);
      if (q.infeasibleM2 > 0) add('tela-inviavel', f.id, q.infeasibleM2);
      if (q.noDataM2 > 0) add('sem-dado', f.id, q.noDataM2);
      if (q.resolutionMm > project.perfil.calculo.resolucaoMm) {
        add('malha-grosseira', f.id, q.resolutionMm);
      }
    }
    const p = progress.get(f.id)!;
    if (p.measured < p.total) add('levantamento-incompleto', f.id, p.total - p.measured);
  }
  return out.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}
