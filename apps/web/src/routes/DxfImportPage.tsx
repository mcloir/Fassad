import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  applyLayout,
  DRAWING_ELEMENTS,
  drawingLayers,
  initialAssignment,
  interpretDrawing,
  layerMapOf,
  layoutImpact,
  MAX_LAYERS_PER_ELEMENT,
  mergeLayerMap,
  putFacade,
  setProfile,
  type Drawing,
  type DrawingUnit,
  type Facade,
  type LayerAssignment,
  type Project,
} from '@fassad/core';
import { FILE_TOO_LARGE_DXF, MAX_DXF_BYTES, readDxf } from '@fassad/dxf';
import { Button, Card, Columns, ErrorText, PageHeader } from '../ui/kit';
import { readChosenBytes } from '../ui/file';
import { parseDecimal } from '../ui/format';
import { newId } from '../state/ids';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { describeLoss, LayerTable, LayoutPreview, ScaleCard } from './DxfPanels';
import { P } from './paths';

export const DXF_ORIGIN_WARNING =
  'Importe só desenhos que você conhece. O arquivo é lido aqui, no seu computador; nada é gravado antes de você aplicar.';

const originOf = (text: string) => (text.trim() === '' ? null : parseDecimal(text));

/** Estado do assistente: arquivo lido, mapeamento, unidade e origem, e o layout que resulta deles. */
function useDxfDraft(project: Project) {
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [error, setError] = useState('');
  const [mapping, setMapping] = useState<LayerAssignment>(new Map());
  const [unit, setUnit] = useState<DrawingUnit | null>(null);
  const [originX, setOriginX] = useState('');
  const [originY, setOriginY] = useState('');

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const read = await readChosenBytes(file, MAX_DXF_BYTES, FILE_TOO_LARGE_DXF);
    if ('error' in read) return setError(read.error);
    const result = readDxf(read.bytes);
    if (!result.ok) return setError(result.error);
    setError('');
    setDrawing(result.value);
    setMapping(initialAssignment(drawingLayers(result.value), project.perfil.dxf.camadas));
    setUnit(result.value.suggestedUnit);
  };

  const ox = originOf(originX);
  const oy = originOf(originY);
  const originBad =
    (originX.trim() !== '' && ox === null) || (originY.trim() !== '' && oy === null);
  const layout = useMemo(
    () =>
      drawing && unit && !originBad
        ? interpretDrawing(drawing, layerMapOf(mapping), { unit, originX: ox, originY: oy })
        : null,
    [drawing, unit, mapping, ox, oy, originBad],
  );
  return {
    drawing,
    error,
    mapping,
    unit,
    originX,
    originY,
    originBad,
    layout,
    onFile,
    setMapping,
    setUnit,
    setOriginX,
    setOriginY,
  };
}

function FileCard({
  hasDrawing,
  error,
  onFile,
}: {
  hasDrawing: boolean;
  error: string;
  onFile: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <Card className="space-y-3">
      <h2>Arquivo DXF</h2>
      <p className="text-sm">
        Elevação da fachada em DXF (ASCII, 2D). DWG não é lido: converta para DXF com o ODA File
        Converter ou o LibreDWG. {DXF_ORIGIN_WARNING}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={hasDrawing ? 'secondary' : 'primary'}
          onClick={() => input.current?.click()}
        >
          {hasDrawing ? 'Escolher outro arquivo' : 'Escolher arquivo DXF'}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".dxf"
          className="hidden"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => void onFile(e)}
        />
      </div>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function DxfBody({ project, facade }: { project: Project; facade: Facade }) {
  const navigate = useNavigate();
  const update = useProjects((s) => s.update);
  const [saveMap, setSaveMap] = useState(true);
  const [applyError, setApplyError] = useState('');
  const d = useDxfDraft(project);
  const { drawing, layout } = d;

  const chosen = layerMapOf(d.mapping);
  const present = new Set(d.mapping.keys());
  const merged = mergeLayerMap(project.perfil.dxf.camadas, chosen, present);
  const tooManyLayers = DRAWING_ELEMENTS.some((e) => merged[e].length > MAX_LAYERS_PER_ELEMENT);

  const apply = async () => {
    if (!layout || !layout.ok) return;
    const impact = layoutImpact(facade, layout);
    const lost = describeLoss(impact);
    if (lost && !window.confirm(`Aplicar o desenho? ${lost} Isso não pode ser desfeito.`)) return;
    let changed = false;
    const ok = await update((p, now) => {
      // Sobre a fachada atual do projeto (outra aba pode ter mudado), não sobre a da conferência:
      // se ela sumiu ou o que se perde já não é o que o usuário confirmou, nada é gravado.
      const current = p.fachadas.find((f) => f.id === facade.id);
      if (!current || describeLoss(layoutImpact(current, layout)) !== lost) {
        changed = true;
        return p;
      }
      const done = putFacade(p, applyLayout(current, layout, newId), now);
      return saveMap && !tooManyLayers
        ? setProfile(done, { ...done.perfil, dxf: { camadas: merged } }, now)
        : done;
    });
    if (changed) setApplyError('A fachada mudou depois da conferência. Confira de novo e aplique.');
    else if (ok) void navigate(P.geometria(project.id, facade.id));
  };

  return (
    <Columns>
      <FileCard hasDrawing={!!drawing} error={d.error} onFile={d.onFile} />
      {drawing && (
        <>
          <LayerTable
            layers={drawingLayers(drawing)}
            mapping={d.mapping}
            onChange={(layer, el) => d.setMapping((m) => new Map(m).set(layer, el))}
          />
          <ScaleCard
            unit={d.unit}
            suggested={drawing.suggestedUnit}
            originX={d.originX}
            originY={d.originY}
            onUnit={d.setUnit}
            onOriginX={d.setOriginX}
            onOriginY={d.setOriginY}
          />
          {d.originBad && <ErrorText>Origem: informe um número, ou deixe vazio.</ErrorText>}
          {!d.unit && (
            <p className="text-sm text-attention">Escolha a unidade do desenho para continuar.</p>
          )}
          {layout && !layout.ok && <ErrorText>{layout.error}</ErrorText>}
          {layout?.ok && <LayoutPreview layout={layout} impact={layoutImpact(facade, layout)} />}
          <Card className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={saveMap}
                onChange={(e) => setSaveMap(e.target.checked)}
              />
              Guardar este mapeamento de camadas no perfil do projeto
            </label>
            {saveMap && tooManyLayers && (
              <p className="text-sm text-attention">
                Um elemento passou de {MAX_LAYERS_PER_ELEMENT} camadas: o mapeamento não cabe no
                perfil e não será guardado (a importação continua valendo).
              </p>
            )}
            <ErrorText>{applyError}</ErrorText>
            <div>
              <Button disabled={layout?.ok !== true} onClick={() => void apply()}>
                Aplicar à fachada
              </Button>
            </div>
          </Card>
        </>
      )}
    </Columns>
  );
}

/** Importa a elevação da fachada de um DXF: camadas, unidade e origem, conferência e aplicação. */
export function DxfImportPage() {
  const { projectId, facadeId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const facade = project?.fachadas.find((f) => f.id === facadeId);
  const back = project ? P.importar(project.id) : '/';
  if (!project || !facade) {
    return (
      <RouteMissing
        title="Importar DXF"
        back={back}
        loading={loading}
        message="Fachada não encontrada neste projeto."
      />
    );
  }
  return (
    <>
      <PageHeader title={`Importar DXF · ${facade.nome}`} back={back} />
      <DxfBody key={facade.id} project={project} facade={facade} />
    </>
  );
}
