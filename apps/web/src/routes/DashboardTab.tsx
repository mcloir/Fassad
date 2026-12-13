import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  projectAlerts,
  sumBuckets,
  surveyProgress,
  summarize,
  type AlertCode,
  type Facade,
  type Project,
  type ProjectAlert,
} from '@fassad/core';
import { Button, Card, Empty, LinkButton } from '../ui/kit';
import { CLASS_LABEL, KIND_LABEL, KIND_STYLES } from '../ui/classes';
import { MapThumb } from '../ui/MapThumb';
import { StackedBar } from '../ui/StackedBar';
import { formatCount, formatM2, plural } from '../ui/units';
import { useAllQuantities, useFacadeSurface } from './useSurface';
import { P } from './paths';

const ALERT_TEXT: Record<AlertCode, (a: ProjectAlert) => string> = {
  'fora-do-admissivel': (a) => `${formatM2(a.value ?? 0)} em «${CLASS_LABEL['out-of-range']}»`,
  'tela-inviavel': (a) =>
    `${formatM2(a.value ?? 0)} com tela cuja camada cheia não cabe nos limites`,
  'orcamento-estourado': () => 'Cálculo acima do orçamento: reduza a malha ou divida a fachada',
  'sem-dado': (a) => `${formatM2(a.value ?? 0)} em «${KIND_LABEL['no-data']}»`,
  'malha-grosseira': (a) => `Malha de ${a.value} mm, mais grossa que a do perfil`,
  'fachada-incompleta': () => 'Faltam arames (mínimo 2) ou pavimentos',
  'levantamento-incompleto': (a) => `${plural(a.value ?? 0, 'ponto', 'pontos')} por medir`,
};
/** Alertas visíveis antes de "Mostrar todos" (os mais graves vêm primeiro). */
const ALERTS_SHOWN = 6;
const SEVERITY_LABEL = { alta: 'Alta', media: 'Média', info: 'Informativo' } as const;

function ProgressCard({ project }: { project: Project }) {
  const p = surveyProgress(project);
  return (
    <Card className="space-y-2">
      <h2>Levantamento</h2>
      {p.percent === null ? (
        <p className="text-sm ui-muted">Sem pontos a medir: cadastre arames e pavimentos.</p>
      ) : (
        <>
          <p className="text-2xl font-semibold tabular-nums">{p.percent}%</p>
          <progress
            className="h-2 w-full"
            value={p.measured}
            max={p.total}
            aria-label="Pontos medidos"
          />
          <p className="text-sm ui-muted">
            {formatCount(p.measured)} de {formatCount(p.total)} pontos medidos
          </p>
        </>
      )}
      <LinkButton to={P.formularios(project.id)} variant="secondary">
        Ir para Formulários
      </LinkButton>
    </Card>
  );
}

function AlertsCard({ project, alerts }: { project: Project; alerts: ProjectAlert[] }) {
  const names = new Map(project.fachadas.map((f) => [f.id, f.nome]));
  const [all, setAll] = useState(false);
  const shown = all ? alerts : alerts.slice(0, ALERTS_SHOWN);
  return (
    <Card className="space-y-2">
      <h2>Alertas</h2>
      {alerts.length === 0 ? (
        <p className="text-sm ui-muted">Nenhum alerta.</p>
      ) : (
        <ul className="divide-y divide-line text-sm">
          {shown.map((a, i) => (
            <li key={i} className="py-1.5">
              <span className="font-medium">{SEVERITY_LABEL[a.severity]}</span>
              {a.facadeId && <span> · {names.get(a.facadeId)}</span>}
              <span className="block ui-muted">{ALERT_TEXT[a.code](a)}</span>
            </li>
          ))}
        </ul>
      )}
      {alerts.length > ALERTS_SHOWN && (
        <Button variant="secondary" aria-pressed={all} onClick={() => setAll(!all)}>
          {all ? 'Mostrar só os mais graves' : `Mostrar todos os ${alerts.length} alertas`}
        </Button>
      )}
    </Card>
  );
}

function FacadeThumb({ project, facade }: { project: Project; facade: Facade }) {
  const built = useFacadeSurface(project, facade);
  return (
    <li className="space-y-1 text-center">
      <Link
        to={P.decisao(project.id, facade.id)}
        className="block font-medium text-accent hover:underline"
      >
        {facade.nome}
      </Link>
      {built && 'surface' in built ? (
        <MapThumb surface={built.surface} label={`Mapa de classes da fachada ${facade.nome}`} />
      ) : (
        <p className="text-xs ui-muted">Sem mapa: cálculo acima do orçamento.</p>
      )}
    </li>
  );
}

/** Aba Painel: números do projeto, progresso do levantamento, alertas, classes e miniaturas. */
export function DashboardView({ project }: { project: Project }) {
  const s = summarize(project);
  const { list, meshes, failed } = useAllQuantities(project);
  const alerts = useMemo(() => {
    const byId = new Map<string, (typeof list)[number] | null>(
      project.fachadas.map((f) => [f.id, list.find((q) => q.facadeId === f.id) ?? null]),
    );
    return projectAlerts(project, byId);
  }, [project, list]);
  const total = sumBuckets(list);
  const areas = [
    total.cutM2,
    total.singleM2,
    total.meshM2,
    total.outM2,
    total.noDataM2,
    total.openingM2,
  ];
  const parts = KIND_STYLES.map((style, i) => ({ style, m2: areas[i]! }));
  return (
    <>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {plural(s.fachadas, 'fachada', 'fachadas')} ·{' '}
        {plural(s.pavimentos, 'pavimento', 'pavimentos')}
        {failed.length > 0 && ` · ${failed.length} sem cálculo`}
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <ProgressCard project={project} />
          <Card className="space-y-2">
            <h2>Áreas por classe</h2>
            {list.length === 0 ? (
              <Empty>Sem fachadas calculadas.</Empty>
            ) : (
              <>
                <StackedBar parts={parts} label="Áreas por classe" />
                <p className="text-sm ui-muted">
                  Tela por espessura:{' '}
                  {formatM2([...meshes.values()].reduce((n, m) => n + m.liquidaM2, 0))}
                </p>
              </>
            )}
          </Card>
        </div>
        <AlertsCard project={project} alerts={alerts} />
      </div>
      <Card className="space-y-2">
        <h2>Fachadas</h2>
        {project.fachadas.length === 0 ? (
          <Empty>Nenhuma fachada. Cadastre na aba Geometria.</Empty>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {project.fachadas.map((f) => (
              <FacadeThumb key={f.id} project={project} facade={f} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
