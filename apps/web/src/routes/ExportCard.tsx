import { useState } from 'react';
import {
  evaluateScenarioOrMeasurement,
  exportTableName,
  facadeCellCap,
  facadeDrawing,
  localIsoDate,
  pointsByFacade,
  pointsTable,
  quantitiesTable,
  reportFileName,
  reportParameters,
  sumBuckets,
  sumMesh,
  SurfaceBudgetError,
  taliscaCount,
  type Project,
  type ScenarioEvaluation,
} from '@fassad/core';
import { dxfFileName, writeDxf } from '@fassad/dxf';
import { buildReport } from '@fassad/forms';
import { tableCsv, tableXlsx } from '@fassad/planilha';
import { Button, Card, ErrorText, Field, Select } from '../ui/kit';
import { XLSX_TYPE, downloadFile } from '../ui/file';

const BASELINE = '';

/** Avalia todas as fachadas no cenário escolhido; erro neutro se o cálculo passar do orçamento. */
function evaluateAll(
  project: Project,
  scenarioId: string,
): ScenarioEvaluation[] | { error: string } {
  const sc = project.cenarios.find((c) => c.id === scenarioId) ?? null;
  try {
    return project.fachadas.map((f) =>
      evaluateScenarioOrMeasurement(f, sc, project.perfil, facadeCellCap(project.fachadas.length)),
    );
  } catch (e) {
    if (e instanceof SurfaceBudgetError) return { error: e.message };
    throw e;
  }
}

const dateText = (now: Date) => localIsoDate(now).split('-').reverse().join('/');

function reportFor(project: Project, scenarioId: string, now: Date) {
  const ev = evaluateAll(project, scenarioId);
  if ('error' in ev) return { ok: false as const, error: ev.error };
  const points = pointsByFacade(project);
  const first = ev[0];
  return buildReport({
    projeto: project.nome,
    cenario: project.cenarios.find((c) => c.id === scenarioId)?.nome ?? null,
    data: dateText(now),
    parametros: first
      ? reportParameters(first.surface.layers, first.surface.effectiveResolutionMm)
      : [],
    fachadas: ev.map((e) => ({
      nome: e.facade.nome,
      surface: e.surface,
      q: e.q,
      mesh: e.mesh,
      taliscas: taliscaCount(e.facade, project.perfil).total,
      pontos: points.get(e.facade.id) ?? [],
    })),
  });
}

function quantitiesFor(project: Project, scenarioId: string) {
  const ev = evaluateAll(project, scenarioId);
  if ('error' in ev) return ev;
  const meshes = new Map(ev.map((e) => [e.facade.id, e.mesh] as const));
  return quantitiesTable(
    project.fachadas,
    ev.map((e) => e.q),
    meshes,
    {
      bucket: sumBuckets(ev.map((e) => e.q)),
      mesh: sumMesh(
        ev.map((e) => e.mesh),
        project.perfil,
      ),
    },
    new Map(ev.map((e) => [e.facade.id, taliscaCount(e.facade, project.perfil).total] as const)),
  );
}

/** Relatório PDF, planilhas (pontos e quantitativos) e DXF do desenho: tudo gerado neste navegador. */
export function ExportCard({ project }: { project: Project }) {
  const [scenarioId, setScenarioId] = useState(BASELINE);
  const [error, setError] = useState('');
  const ready = project.fachadas.some((f) => f.arames.length > 0 && f.pavimentos.length > 0);
  const run = (task: (now: Date) => string | void) => {
    try {
      setError(task(new Date()) ?? '');
    } catch {
      setError('Não foi possível gerar o arquivo.');
    }
  };
  const report = () =>
    run((now) => {
      const r = reportFor(project, scenarioId, now);
      if (!r.ok) return r.error;
      downloadFile(reportFileName(now), r.bytes, 'application/pdf');
    });
  const quantities = (kind: 'csv' | 'xlsx') =>
    run((now) => {
      const t = quantitiesFor(project, scenarioId);
      if ('error' in t) return t.error;
      const name = exportTableName('quantitativos', kind, now);
      if (kind === 'csv') downloadFile(name, tableCsv(t), 'text/csv;charset=utf-8');
      else downloadFile(name, tableXlsx('Quantitativos', t, now), XLSX_TYPE);
    });
  const points = (kind: 'csv' | 'xlsx') =>
    run((now) => {
      const t = pointsTable(project);
      const name = exportTableName('pontos', kind, now);
      if (kind === 'csv') downloadFile(name, tableCsv(t), 'text/csv;charset=utf-8');
      else downloadFile(name, tableXlsx('Pontos', t, now), XLSX_TYPE);
    });
  const dxf = (facadeId: string) =>
    run((now) => {
      const f = project.fachadas.find((x) => x.id === facadeId);
      if (f) downloadFile(dxfFileName(now), writeDxf(facadeDrawing(f)), 'application/dxf');
    });
  return (
    <Card className="space-y-3">
      <h2>Relatório e exportações</h2>
      <p className="text-sm">
        Tudo é gerado neste navegador. Os nomes dos arquivos são neutros; o nome do projeto e das
        fachadas aparece só dentro do relatório.
      </p>
      {project.cenarios.length > 0 && (
        <Field label="Cenário dos quantitativos e do relatório">
          <Select value={scenarioId} onChange={(e) => setScenarioId(e.target.value)}>
            <option value={BASELINE}>Medição (levantamento, não editável)</option>
            {project.cenarios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!ready} onClick={report}>
          Relatório (PDF)
        </Button>
        <Button variant="secondary" disabled={!ready} onClick={() => quantities('xlsx')}>
          Quantitativos (XLSX)
        </Button>
        <Button variant="secondary" disabled={!ready} onClick={() => quantities('csv')}>
          Quantitativos (CSV)
        </Button>
        <Button variant="secondary" disabled={!ready} onClick={() => points('xlsx')}>
          Pontos (XLSX)
        </Button>
        <Button variant="secondary" disabled={!ready} onClick={() => points('csv')}>
          Pontos (CSV)
        </Button>
      </div>
      <ul className="space-y-2">
        {project.fachadas
          .filter((f) => f.arames.length > 0)
          .map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.nome}</span>
              <Button variant="secondary" onClick={() => dxf(f.id)}>
                Desenho (DXF)
              </Button>
            </li>
          ))}
      </ul>
      <ErrorText>{error}</ErrorText>
      <p className="text-xs ui-muted">
        O DXF leva contorno, pisos, arames, vãos, juntas e áreas desenhadas, em camadas nomeadas
        FASSAD-…, em milímetros. Textos de planilha que comecem com =, +, - ou @ saem neutralizados.
      </p>
    </Card>
  );
}
