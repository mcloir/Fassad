import { useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  missingPoints,
  readSurveyTable,
  summarize,
  surveyFileName,
  type Project,
} from '@fassad/core';
import { readSurveyFile, surveyCsv, surveyXlsx } from '@fassad/planilha';
import { Button, Card, ErrorText } from '../ui/kit';
import { XLSX_TYPE, downloadFile, readChosenBytes } from '../ui/file';
import { formatCount, plural } from '../ui/units';
import { useProjects } from '../state/projects';

/** Texto fixo de origem (ADR 0004): vale no cartão e na conferência. */
export const SURVEY_ORIGIN_WARNING =
  'Importe só planilhas emitidas por este app e recebidas de quem você conhece. As medidas só são gravadas depois que você confirmar.';

function useSurveyImport(project: Project) {
  const navigate = useNavigate();
  const current = useProjects((s) => s.current);
  const setPendingSurvey = useProjects((s) => s.setPendingSurvey);
  const [error, setError] = useState('');
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !current) return;
    const read = await readChosenBytes(file);
    if ('error' in read) return setError(read.error);
    const table = readSurveyFile(file.name, read.bytes);
    if (!table.ok) return setError(table.error);
    const result = readSurveyTable(project, table.value);
    if (!result.ok) return setError(result.error);
    setError('');
    setPendingSurvey({
      projectId: project.id,
      revision: current.revision,
      fileName: file.name.slice(0, 120),
      updates: result.updates,
      report: result.report,
    });
    void navigate(`/projetos/${project.id}/levantamento/conferir`);
  };
  return { error, onFile };
}

/** Levantamento de campo do projeto: emitir a planilha, importar a preenchida, digitar na grade. */
export function SurveyCard({ project }: { project: Project }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const imp = useSurveyImport(project);
  const s = summarize(project);
  const ready = s.pontos > 0;
  const emit = (kind: 'xlsx' | 'csv') => {
    const now = new Date();
    if (kind === 'xlsx') {
      downloadFile(surveyFileName('xlsx', now), surveyXlsx(project, now), XLSX_TYPE);
    } else {
      downloadFile(surveyFileName('csv', now), surveyCsv(project), 'text/csv;charset=utf-8');
    }
  };
  return (
    <Card className="space-y-3">
      <h2>Levantamento de campo</h2>
      <p className="text-sm">
        {ready
          ? `${formatCount(s.pontosMedidos)} de ${plural(s.pontos, 'ponto', 'pontos')} com medida; ${formatCount(missingPoints(project))} sem medida. Ponto é um arame num pavimento, em uma base (alvenaria ou estrutura).`
          : 'Cadastre os pavimentos e os arames de uma fachada para emitir a planilha e digitar as medidas.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={!ready} onClick={() => emit('xlsx')}>
          Baixar planilha (XLSX)
        </Button>
        <Button variant="secondary" disabled={!ready} onClick={() => emit('csv')}>
          Baixar planilha (CSV)
        </Button>
        <Button variant="secondary" disabled={!ready} onClick={() => fileInput.current?.click()}>
          Importar planilha preenchida
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx,.csv"
          className="hidden"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => void imp.onFile(e)}
        />
      </div>
      <ErrorText>{imp.error}</ErrorText>
      {project.fachadas.some((f) => f.arames.length > 0) && (
        <p className="text-sm">
          Digitar direto na grade:{' '}
          {project.fachadas
            .filter((f) => f.arames.length > 0)
            .map((f, i) => (
              <span key={f.id}>
                {i > 0 && ' · '}
                <Link
                  to={`/projetos/${project.id}/fachadas/${f.id}/levantamento`}
                  className="font-medium text-accent"
                >
                  {f.nome}
                </Link>
              </span>
            ))}
        </p>
      )}
      <p className="text-xs ui-muted">
        A planilha emitida leva os nomes das fachadas, dos pavimentos e dos arames deste projeto:
        guarde-a como o próprio projeto. {SURVEY_ORIGIN_WARNING}
      </p>
    </Card>
  );
}
