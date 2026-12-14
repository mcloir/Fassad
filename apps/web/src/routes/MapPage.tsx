import { useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  finishDistanceMm,
  inspectAt,
  type DecisionPoint,
  type Facade,
  type Project,
  type Surface,
} from '@fassad/core';
import { Card, Empty, PageHeader, Segmented } from '../ui/kit';
import type { MapMode } from '../ui/map-draw';
import { formatMm, formatMmOne } from '../ui/format';
import { formatM } from '../ui/units';
import { useOpenProject } from './useOpenProject';
import { useFacadeSurface, useSlicedSurface, type Built } from './useSurface';
import { PointCutCard } from './PointCutPanels';
import { PointsTable } from './PointsTable';
import { SlicerCard } from './SlicerCard';
import type { MapPoint } from './MapCanvas';
import { ElevationPanel } from './ElevationPanel';
import { MapStage } from './MapStage';
import { MetricsPanel } from './MetricsPanel';
import { Inspector, MapLegend } from './MapPanels';
import { CriticalCard, PointsCard } from './DecisionPanels';
import { ChangeLogCard } from './ChangeLogCard';
import { ScenarioCard } from './DecisionScenario';
import { useDecision, type Decision } from './useDecision';
import { P } from './paths';

/** Proporção máxima (altura/largura ou o inverso) que o mapa desenha. */
const MAX_RATIO = 20;

type Layout = 'elevation' | 'table';

const LAYOUTS: ReadonlyArray<{ value: Layout; label: string }> = [
  { value: 'elevation', label: 'Elevação' },
  { value: 'table', label: 'Tabela' },
];

const MODES: ReadonlyArray<{ value: MapMode; label: string }> = [
  { value: 'heat', label: 'Mapa de calor' },
  { value: 'thickness', label: 'Espessura' },
  { value: 'classes', label: 'Classes' },
];

export function MapPage() {
  const { projectId, facadeId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const facade = project?.fachadas.find((f) => f.id === facadeId);
  const built = useFacadeSurface(project, facade);
  const back = project ? P.decisao(project.id) : '/';

  if (!project || !facade || !built || 'error' in built) {
    return (
      <>
        <PageHeader title="Mapa da fachada" back={back} />
        <Card>
          <Empty>
            {built && 'error' in built
              ? built.error
              : loading
                ? 'Carregando…'
                : 'Fachada não encontrada neste projeto.'}
          </Empty>
        </Card>
      </>
    );
  }
  return <MapView key={facade.id} project={project} facade={facade} built={built} back={back} />;
}

function MapView({
  project,
  facade,
  built,
  back,
}: {
  project: Project;
  facade: Facade;
  built: Extract<Built, { surface: Surface }>;
  back: string;
}) {
  const [mode, setMode] = useState<MapMode>('heat');
  const [layout, setLayout] = useState<Layout>('elevation');
  const [selected, setSelected] = useState<MapPoint | null>(null);
  const d = useDecision(project, facade);
  // Base com os cortes por ponto já aceitos (ADR 0028); o Δ entra por cima.
  const cutBuilt = useFacadeSurface(project, d.cutFacade);
  const base = cutBuilt && !('error' in cutBuilt) ? cutBuilt : built;
  const sliced = useSlicedSurface(project, d.cutFacade, base, d.delta);
  // A Medição como abre: sem cortes e com o acabamento ancorado no mais saliente (ADR 0023); é o que os cortes melhoram.
  const baseline = useSlicedSurface(project, facade, built, d.startDelta);
  const { surface } = sliced;
  const limits = project.perfil.camadas;
  return (
    <>
      <MapWorkspace
        head={
          <>
            <PageHeader title={`Mapa: ${facade.nome}`} back={back} />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {project.nome} · perfil «{project.perfil.nome}»: camada de{' '}
              {formatMmOne(limits.minimaMm)} a {formatMmOne(limits.maximaMm)}, total até{' '}
              {formatMmOne(limits.totalMaximaMm)}, valor de partida {formatMmOne(surface.startMm)}{' '}
              (arame guia à referência). Plano de acabamento a{' '}
              {formatMmOne(finishDistanceMm(surface.startMm, d.delta))} do arame guia.
            </p>
            {surface.effectiveResolutionMm > surface.resolutionMm && (
              <p className="text-sm text-attention">
                Atenção: pelo teto de células do perfil, a malha usa{' '}
                {formatMm(surface.effectiveResolutionMm)} em vez dos{' '}
                {formatMm(surface.resolutionMm)} pedidos.
              </p>
            )}
          </>
        }
        project={project}
        facade={facade}
        d={d}
        built={base}
        baseline={baseline}
        layout={layout}
        sliced={sliced}
        selected={selected}
        onSelect={setSelected}
        mode={mode}
        bar={
          <>
            <Segmented label="Visualização" value={layout} onChange={setLayout} options={LAYOUTS} />
            {layout === 'elevation' && (
              <Segmented label="Modo do mapa" value={mode} onChange={setMode} options={MODES} />
            )}
          </>
        }
      />
    </>
  );
}

/** Mapa com os pontos de decisão (esquerda) e os cartões de ajuste (direita). */
function MapWorkspace({
  project,
  facade,
  d,
  built,
  baseline,
  layout,
  sliced,
  selected,
  onSelect,
  mode,
  bar,
  head,
}: {
  bar: React.ReactNode;
  head: React.ReactNode;
  project: Project;
  facade: Facade;
  d: Decision;
  built: Computed;
  baseline: Computed;
  layout: Layout;
  sliced: Computed;
  selected: MapPoint | null;
  onSelect: (p: MapPoint | null) => void;
  mode: MapMode;
}) {
  const { surface, q } = sliced;
  const usable = surface.dataRangeMm !== null && q.coatableM2 - q.noDataM2 > 0;
  const drawable = isDrawable(surface);
  const info = selected ? inspectAt(surface, selected.xMm, selected.yMm) : null;
  const selectedKey = keyAt(d.points, selected);
  const table = usable && layout === 'table';
  const view = table ? (
    <PointsTable
      facade={facade}
      d={d}
      minLayerMm={project.perfil.camadas.minimaMm}
      selectedKey={selectedKey}
      onSelect={onSelect}
    />
  ) : (
    <MapCard
      project={project}
      facade={facade}
      d={d}
      surface={surface}
      usable={usable}
      mode={mode}
      selected={selected}
      onSelect={onSelect}
    />
  );
  return (
    <MapStage
      head={head}
      bar={bar}
      view={view}
      data={usable && <MetricsPanel base={baseline} now={sliced} />}
      controls={
        <>
          {usable && drawable && layout === 'elevation' && (
            <PointsCard
              facade={facade}
              d={d}
              minLayerMm={project.perfil.camadas.minimaMm}
              selectedKey={selectedKey}
              onSelect={onSelect}
            />
          )}
          {usable && (
            <DecisionAside
              project={project}
              facade={facade}
              d={d}
              built={built}
              sliced={sliced}
              selected={selected}
              info={info}
              mode={mode}
            />
          )}
        </>
      }
    />
  );
}

/** Cartão do mapa: a elevação, ou o motivo de não haver o que desenhar. */
function MapCard({
  project,
  facade,
  d,
  surface,
  usable,
  mode,
  selected,
  onSelect,
}: {
  project: Project;
  facade: Facade;
  d: Decision;
  surface: Surface;
  usable: boolean;
  mode: MapMode;
  selected: MapPoint | null;
  onSelect: (p: MapPoint | null) => void;
}) {
  const measured = facade.pontos.filter((p) => p.medidaMm !== null).length;
  return (
    <>
      {usable && !isDrawable(surface) ? (
        <Empty>
          A proporção da fachada ({formatM(surface.widthMm)} × {formatM(surface.heightMm)}) é
          extrema demais para desenhar o mapa. Confira a largura e os pavimentos; os quantitativos
          continuam valendo.
        </Empty>
      ) : !usable ? (
        <Empty>
          {measured === 0
            ? 'Ainda não há medidas nesta fachada. Registre o levantamento para ver o mapa.'
            : 'As medidas ainda não formam uma superfície: são precisos pelo menos dois arames, com medidas nos pavimentos vizinhos.'}{' '}
          <Link to={P.grade(project.id, facade.id)} className="font-medium text-accent">
            Ir para o levantamento
          </Link>
        </Empty>
      ) : (
        <ElevationPanel
          facade={facade}
          surface={surface}
          mode={mode}
          selected={selected}
          onSelect={onSelect}
          points={d.points}
          magnet={d.magnet}
          valueMode={d.valueMode}
          units={d.showUnits}
          showAll={d.showAll}
          cutOf={d.cutOf}
        />
      )}
    </>
  );
}

/** A proporção da fachada cabe no desenho do mapa. */
const isDrawable = (s: Surface) => {
  const ratio = s.heightMm / s.widthMm;
  return ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO;
};

/** Chave do ponto medido que está exatamente sob o ponto selecionado, se houver. */
const keyAt = (points: readonly DecisionPoint[], at: MapPoint | null) =>
  points.find((x) => x.point.xMm === at?.xMm && x.point.yMm === at?.yMm)?.key ?? null;

type Computed = Extract<Built, { surface: Surface }>;

/** Coluna lateral da aba Decisão: cenário, ponto crítico, ajuste livre, pontos, inspeção e legenda. */
function DecisionAside({
  project,
  facade,
  d,
  built,
  sliced,
  selected,
  info,
  mode,
}: {
  project: Project;
  facade: Facade;
  d: Decision;
  built: Computed;
  sliced: Computed;
  selected: MapPoint | null;
  info: ReturnType<typeof inspectAt> | null;
  mode: MapMode;
}) {
  const limits = project.perfil.camadas;
  return (
    <div className="space-y-4">
      <PointCutCard
        d={d}
        facade={facade}
        row={d.points.find((p) => p.key === keyAt(d.points, selected)) ?? null}
        startMm={built.surface.startMm}
        maxCutMm={limits.totalMaximaMm}
      />
      <ScenarioCard project={project} facade={facade} d={d} />
      <CriticalCard d={d} facade={facade} startMm={built.surface.startMm} />
      <ChangeLogCard log={d.log} />
      <SlicerCard
        key={d.reload}
        deltaMm={d.delta}
        maxTotalMm={limits.totalMaximaMm}
        onChange={d.adjust}
      />
      <Inspector info={info} />
      <MapLegend surface={sliced.surface} q={sliced.q} mode={mode} />
      <p className="text-xs ui-muted">
        Os quantitativos desta fachada estão na tela{' '}
        <Link to={P.relatorios(project.id)} className="font-medium text-accent">
          Quantitativos
        </Link>
        , com os mesmos números.
      </p>
    </div>
  );
}
