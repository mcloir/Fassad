import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { MAX_REPORTED, type SurveyReport } from '@fassad/core';
import { Button, Card, Columns, Empty, ErrorText, PageHeader } from '../ui/kit';
import { formatMm } from '../ui/format';
import { formatCount, plural } from '../ui/units';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { SURVEY_ORIGIN_WARNING } from './SurveyCard';
import { P } from './paths';

function ExtremesNotes({ report }: { report: SurveyReport }) {
  return (
    <>
      {report.minMm !== null && report.maxMm !== null && (
        <p className="text-sm">
          Menor medida da planilha: <strong>{formatMm(report.minMm)}</strong>; maior:{' '}
          <strong>{formatMm(report.maxMm)}</strong>. Confira os extremos antes de gravar.
        </p>
      )}
      {report.zeros > 0 && (
        <p className="border-l-4 border-attention pl-3 text-sm">
          <span className="font-semibold">Atenção: </span>
          {plural(report.zeros, 'linha tem medida 0 mm', 'linhas têm medida 0 mm')}. Zero só vale se
          o arame realmente encosta no substrato.
        </p>
      )}
    </>
  );
}

function SavedCard({ report, back }: { report: SurveyReport; back: string }) {
  return (
    <>
      <PageHeader title="Medidas gravadas" back={back} />
      <Card className="space-y-3">
        <p className="text-sm text-positive">
          {plural(report.accepted, 'medida gravada', 'medidas gravadas')} no projeto:{' '}
          {formatCount(report.added)} novas, {formatCount(report.overwrittenTotal)} que mudaram um
          valor e {formatCount(report.unchanged)} iguais às já gravadas.
        </p>
        <p className="text-sm">
          {plural(report.missing, 'ponto continua', 'pontos continuam')} sem medida.
        </p>
        <Link to={back} className="text-sm font-medium text-accent">
          Voltar ao projeto
        </Link>
      </Card>
    </>
  );
}

function RejectedCard({ report }: { report: SurveyReport }) {
  if (report.rejectedTotal === 0) return null;
  return (
    <Card className="space-y-2">
      <h2>Linhas recusadas</h2>
      <p className="text-xs ui-muted">
        Estas linhas não serão gravadas.
        {report.rejectedTotal > MAX_REPORTED &&
          ` Mostrando ${formatCount(MAX_REPORTED)} de ${formatCount(report.rejectedTotal)}.`}
      </p>
      <ul className="divide-y divide-line text-sm">
        {report.rejected.map((r) => (
          <li key={r.linha} className="py-1.5">
            <span className="font-medium tabular-nums">Linha {formatCount(r.linha)}:</span>{' '}
            {r.motivo}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function OverwrittenCard({ report }: { report: SurveyReport }) {
  if (report.overwrittenTotal === 0) return null;
  return (
    <Card className="space-y-2">
      <h2>Medidas que vão mudar</h2>
      <p className="text-xs ui-muted">
        Pontos que já tinham medida e passam a ter outra.
        {report.overwrittenTotal > MAX_REPORTED &&
          ` Mostrando ${formatCount(MAX_REPORTED)} de ${formatCount(report.overwrittenTotal)}.`}
      </p>
      <ul className="divide-y divide-line text-sm">
        {report.overwritten.map((o, i) => (
          <li key={i} className="py-1.5">
            {o.fachada} · {o.pavimento} · arame {o.arame} · {o.ponto}:{' '}
            <span className="tabular-nums">
              {formatMm(o.antes)} → {formatMm(o.depois)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * Conferência obrigatória antes de gravar as medidas de uma planilha importada (ADR 0004): só
 * contagens, motivos de recusa (sem repetir o conteúdo das células) e os pontos que mudarão.
 */
export function SurveyReviewPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { project } = useOpenProject(projectId);
  const pending = useProjects((s) => s.pendingSurvey);
  const setPendingSurvey = useProjects((s) => s.setPendingSurvey);
  const confirmSurvey = useProjects((s) => s.confirmSurvey);
  const error = useProjects((s) => s.error);
  const [saved, setSaved] = useState<SurveyReport | null>(null);
  const back = projectId ? P.formularios(projectId) : '/';

  if (saved !== null) return <SavedCard report={saved} back={back} />;
  if (!project || !pending || pending.projectId !== projectId) {
    return (
      <>
        <PageHeader title="Importar planilha" back={back} />
        <Card>
          <Empty>Nenhuma planilha para conferir. Escolha o arquivo na tela do projeto.</Empty>
        </Card>
      </>
    );
  }
  const { report } = pending;
  const cancel = () => {
    setPendingSurvey(null);
    void navigate(back);
  };
  const confirm = async () => {
    const done = pending.report;
    if (await confirmSurvey()) setSaved(done);
  };
  const rows: Array<[string, number, boolean]> = [
    ['Linhas aceitas', report.accepted, false],
    ['Medidas novas (ponto sem medida)', report.added, true],
    ['Medidas que mudam um valor já medido', report.overwrittenTotal, true],
    ['Medidas iguais às já gravadas', report.unchanged, true],
    ['Linhas em branco (ignoradas)', report.blank, false],
    ['Linhas recusadas', report.rejectedTotal, false],
    ['Pontos do projeto que não estão na planilha', report.notListed, false],
    ['Pontos que continuam sem medida depois de gravar', report.missing, false],
  ];
  return (
    <>
      <PageHeader title="Importar planilha" back={back} />
      <Columns>
        <Card className="space-y-3">
          <h2>Confira antes de gravar</h2>
          <p className="border-l-4 border-attention pl-3 text-sm">
            <span className="font-semibold">Atenção: </span>
            {SURVEY_ORIGIN_WARNING}
          </p>
          <p className="text-sm">
            Arquivo escolhido: <span className="font-semibold">{pending.fileName}</span>
          </p>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            {rows.map(([label, n, indent]) => (
              <div key={label} className="flex justify-between gap-2 border-b border-line py-1">
                <dt className={`text-slate-600 dark:text-slate-300 ${indent ? 'pl-4' : ''}`}>
                  {label}
                </dt>
                <dd className="tabular-nums font-medium">{formatCount(n)}</dd>
              </div>
            ))}
          </dl>
          <ErrorText>{error}</ErrorText>
          <div className="flex flex-wrap gap-2">
            <Button disabled={report.accepted === 0} onClick={() => void confirm()}>
              Gravar medidas
            </Button>
            <Button variant="secondary" onClick={cancel}>
              Cancelar
            </Button>
          </div>
          <ExtremesNotes report={report} />
          {report.notListed > 0 && (
            <p className="border-l-4 border-attention pl-3 text-sm">
              <span className="font-semibold">Atenção: </span>
              {plural(
                report.notListed,
                'ponto do projeto não está',
                'pontos do projeto não estão',
              )}{' '}
              na planilha: o projeto pode ter ganhado arames ou pavimentos depois que ela foi
              emitida.
            </p>
          )}
          {report.accepted === 0 && (
            <p className="text-xs ui-muted">
              Nenhuma linha aceita: não há o que gravar. Corrija a planilha e importe de novo.
            </p>
          )}
        </Card>
        <RejectedCard report={report} />
        <OverwrittenCard report={report} />
      </Columns>
    </>
  );
}
