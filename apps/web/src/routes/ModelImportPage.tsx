import { useRef, useState, type ChangeEvent } from 'react';
import { useParams } from 'react-router';
import { layoutImpact, type Facade, type Project, type ProjectionReport } from '@fassad/core';
import { Button, Card, Columns, ErrorText, PageHeader } from '../ui/kit';
import { formatM, plural } from '../ui/units';
import { useModelDraft } from '../model/useModelDraft';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { NewFacadeDraft, useApplyDxf } from './DxfImportPage';
import { ApplyCard, LayoutPreview } from './DxfPanels';
import { FloorsField, MODEL_WARNING, SurfacePlan, SurfaceTable, UnitCard } from './ModelPanels';
import { NEW_FACADE, P } from './paths';

function FileCard(props: {
  hasFile: boolean;
  error: string;
  running: boolean;
  onFile: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onCancel: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <Card className="space-y-3">
      <h2>Arquivo OBJ</h2>
      <p className="text-sm">
        Modelo 3D em OBJ (texto). No SketchUp: Arquivo › Exportar › Modelo 3D › OBJ. {MODEL_WARNING}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={props.hasFile ? 'secondary' : 'primary'}
          onClick={() => input.current?.click()}
        >
          {props.hasFile ? 'Escolher outro arquivo' : 'Escolher arquivo OBJ'}
        </Button>
        {props.running && (
          <Button variant="secondary" onClick={props.onCancel}>
            Cancelar leitura
          </Button>
        )}
        <input
          ref={input}
          type="file"
          accept=".obj"
          className="hidden"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => void props.onFile(e)}
        />
      </div>
      {props.running && <p className="text-sm ui-muted">Lendo o modelo…</p>}
      <ErrorText>{props.error}</ErrorText>
    </Card>
  );
}

function ReportLine({ report }: { report: ProjectionReport }) {
  return (
    <p className="text-sm tabular-nums">
      {plural(report.contorno, 'superfície de contorno', 'superfícies de contorno')} ·{' '}
      {plural(report.vaos, 'vão', 'vãos')}
      {report.vaosApproximated > 0 &&
        ` (${plural(report.vaosApproximated, 'aproximado pelo retângulo', 'aproximados pelo retângulo')})`}
      {report.vaosRefused > 0 &&
        ` · ${plural(report.vaosRefused, 'vão descartado', 'vãos descartados')} (não paralelo à fachada)`}
      {report.depthSpreadMm > 0 && ` · diferença de profundidade ${formatM(report.depthSpreadMm)}`}
    </p>
  );
}

function ModelBody({
  project,
  facade,
  isNew,
}: {
  project: Project;
  facade: Facade;
  isNew: boolean;
}) {
  const d = useModelDraft();
  const [nome, setNome] = useState(facade.nome);
  const { data, layout, projection } = d;
  const { apply, error } = useApplyDxf({ project, facade, isNew, nome, layout, profileMap: null });
  const noContorno = d.roles.size > 0 && ![...d.roles.values()].includes('contorno');
  return (
    <Columns>
      <FileCard
        hasFile={!!d.bytes}
        error={d.error}
        running={d.status.state === 'running'}
        onFile={d.onFile}
        onCancel={d.cancel}
      />
      {d.bytes && (
        <UnitCard
          unit={d.unit}
          upAxis={d.upAxis}
          data={data}
          onUnit={d.setUnit}
          onAxis={d.setUpAxis}
        />
      )}
      {d.bytes && (!d.unit || !d.upAxis) && (
        <p className="text-sm text-attention">
          Escolha a unidade e o eixo vertical para continuar.
        </p>
      )}
      {data && (
        <>
          <SurfacePlan set={data.set} roles={d.roles} />
          <SurfaceTable set={data.set} names={data.names} roles={d.roles} onRole={d.setRole} />
          <FloorsField value={d.floors} bad={d.pisos === null} onChange={d.setFloors} />
          <Card className="space-y-3">
            <h2>Lado de visão</h2>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={d.invert}
                onChange={(e) => d.setInvert(e.target.checked)}
              />
              Ver a fachada pelo outro lado (inverte a esquerda e a direita)
            </label>
          </Card>
          {noContorno && (
            <p className="text-sm text-attention">Marque ao menos uma superfície como contorno.</p>
          )}
          {d.calculating && <p className="text-sm ui-muted">Calculando a elevação…</p>}
          {projection && !projection.ok && <ErrorText>{projection.error}</ErrorText>}
          {projection?.ok && <ReportLine report={projection.value.report} />}
          {layout && !layout.ok && <ErrorText>{layout.error}</ErrorText>}
          {layout?.ok && <LayoutPreview layout={layout} impact={layoutImpact(facade, layout)} />}
          <ApplyCard
            isNew={isNew}
            nome={nome}
            onNome={setNome}
            error={error}
            canApply={layout?.ok === true}
            onApply={() => void apply()}
          />
        </>
      )}
    </Columns>
  );
}

/** Importa a elevação da fachada de um modelo 3D (OBJ): escolhe as superfícies e projeta (ADR 0026). */
export function ModelImportPage() {
  const { projectId, facadeId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const isNew = facadeId === NEW_FACADE;
  const facade = project?.fachadas.find((f) => f.id === facadeId);
  const back = project ? P.importar(project.id) : '/';
  if (!project || (!facade && !isNew)) {
    return (
      <RouteMissing
        title="Importar modelo 3D"
        back={back}
        loading={loading}
        message="Fachada não encontrada neste projeto."
      />
    );
  }
  return (
    <>
      <PageHeader
        title={
          isNew ? 'Importar modelo 3D · nova fachada' : `Importar modelo 3D · ${facade?.nome ?? ''}`
        }
        back={back}
      />
      {facade ? (
        <ModelBody key={facade.id} project={project} facade={facade} isNew={false} />
      ) : (
        <NewFacadeDraft project={project}>
          {(draft) => <ModelBody project={project} facade={draft} isNew />}
        </NewFacadeDraft>
      )}
    </>
  );
}
