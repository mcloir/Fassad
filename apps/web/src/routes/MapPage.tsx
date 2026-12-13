import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { inspectAt, type Facade, type Project, type Surface } from '@fassad/core';
import { Card, Columns, Empty, PageHeader, Segmented, Toolbar, Workspace } from '../ui/kit';
import type { MapMode } from '../ui/map-draw';
import { formatMm } from '../ui/format';
import { formatM } from '../ui/units';
import { useOpenProject } from './useOpenProject';
import { useFacadeSurface, useSlicedSurface, type Built } from './useSurface';
import { SlicerCard } from './SlicerCard';
import { MapCanvas, type MapPoint } from './MapCanvas';
import { Inspector, MapLegend } from './MapPanels';
import { P } from './paths';

/** Proporção máxima (altura/largura ou o inverso) que o mapa desenha. */
const MAX_RATIO = 20;

const MODES: ReadonlyArray<{ value: MapMode; label: string }> = [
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
  const [mode, setMode] = useState<MapMode>('classes');
  const [selected, setSelected] = useState<MapPoint | null>(null);
  const [delta, setDelta] = useState(0);
  const sliced = useSlicedSurface(project, facade, built, delta);
  const { surface, q } = sliced;
  const measured = facade.pontos.filter((p) => p.medidaMm !== null).length;
  const usable = surface.dataRangeMm !== null && q.coatableM2 - q.noDataM2 > 0;
  const ratio = surface.heightMm / surface.widthMm;
  const drawable = ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO;
  const info = selected ? inspectAt(surface, selected.xMm, selected.yMm) : null;
  const limits = project.perfil.camadas;
  return (
    <>
      <PageHeader title={`Mapa: ${facade.nome}`} back={back} />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {project.nome} · perfil «{project.perfil.nome}»: camada de {formatMm(limits.minimaMm)} a{' '}
        {formatMm(limits.maximaMm)}, total até {formatMm(limits.totalMaximaMm)}, valor de partida{' '}
        {formatMm(surface.startMm)}.
      </p>
      <Toolbar>
        <Segmented label="Modo do mapa" value={mode} onChange={setMode} options={MODES} />
      </Toolbar>
      {surface.effectiveResolutionMm > surface.resolutionMm && (
        <p className="text-sm text-attention">
          Atenção: pelo teto de células do perfil, a malha usa{' '}
          {formatMm(surface.effectiveResolutionMm)} em vez dos {formatMm(surface.resolutionMm)}{' '}
          pedidos.
        </p>
      )}
      <Workspace
        even
        main={
          <Card className="space-y-2">
            {usable && !drawable ? (
              <Empty>
                A proporção da fachada ({formatM(surface.widthMm)} × {formatM(surface.heightMm)}) é
                extrema demais para desenhar o mapa. Confira a largura e os pavimentos; os
                quantitativos continuam valendo.
              </Empty>
            ) : !usable ? (
              <Empty>
                {measured === 0
                  ? 'Ainda não há medidas nesta fachada. Registre o levantamento para ver o mapa.'
                  : 'As medidas ainda não formam uma superfície: são precisos pelo menos dois arames, com medidas nos pavimentos vizinhos.'}{' '}
                <Link
                  to={project ? P.grade(project.id, facade.id) : back}
                  className="font-medium text-accent"
                >
                  Ir para o levantamento
                </Link>
              </Empty>
            ) : (
              <MapCanvas
                facade={facade}
                surface={surface}
                mode={mode}
                selected={selected}
                onSelect={setSelected}
              />
            )}
          </Card>
        }
        aside={
          usable && (
            <Columns>
              <SlicerCard
                deltaMm={delta}
                maxTotalMm={limits.totalMaximaMm}
                onChange={setDelta}
                base={built}
                now={sliced}
              />
              <Inspector info={info} />
              <MapLegend surface={surface} q={q} mode={mode} />
              <p className="text-xs ui-muted">
                Os quantitativos desta fachada estão na tela{' '}
                <Link to={P.relatorios(project.id)} className="font-medium text-accent">
                  Quantitativos
                </Link>
                , com os mesmos números.
              </p>
            </Columns>
          )
        }
      />
    </>
  );
}
