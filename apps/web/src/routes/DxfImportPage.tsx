import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  applyLayout,
  defaultPoints,
  drawingInRegion,
  DRAWING_ELEMENTS,
  drawingLayers,
  initialAssignment,
  LIMITS,
  interpretDrawing,
  layerMapOf,
  layoutImpact,
  MAX_LAYERS_PER_ELEMENT,
  mergeLayerMap,
  newFacade,
  putFacade,
  setProfile,
  suggestRegions,
  uniqueName,
  type Drawing,
  type DrawingUnit,
  type Facade,
  type LayerAssignment,
  type Project,
} from '@fassad/core';
import { FILE_TOO_LARGE_DXF, MAX_DXF_BYTES, readDxf } from '@fassad/dxf';
import { Button, Card, Columns, ErrorText, Field, Input, PageHeader } from '../ui/kit';
import { readChosenBytes } from '../ui/file';
import { parseDecimal } from '../ui/format';
import { newId } from '../state/ids';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { GAP_OPTIONS, RegionCard, type RegionRect } from './DxfRegion';
import { describeLoss, LayerTable, LayoutPreview, ScaleCard } from './DxfPanels';
import { NEW_FACADE, P } from './paths';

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
  const [region, setRegion] = useState<RegionRect | null>(null);
  const [gap, setGap] = useState<number>(GAP_OPTIONS[2].value);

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
    setRegion(null);
  };

  const regions = useMemo(
    () => (drawing ? suggestRegions(drawing, { gapFraction: gap }) : []),
    [drawing, gap],
  );
  // Com várias fachadas no desenho, nada é importado até o usuário marcar qual.
  const needsRegion = regions.length > 1 && region === null;
  const scoped = useMemo(
    () => (drawing && region ? drawingInRegion(drawing, region) : drawing),
    [drawing, region],
  );

  const ox = originOf(originX);
  const oy = originOf(originY);
  const originBad =
    (originX.trim() !== '' && ox === null) || (originY.trim() !== '' && oy === null);
  const layout = useMemo(
    () =>
      scoped && unit && !originBad && !needsRegion
        ? interpretDrawing(scoped, layerMapOf(mapping), { unit, originX: ox, originY: oy })
        : null,
    [scoped, unit, mapping, ox, oy, originBad, needsRegion],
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
    region,
    regions,
    gap,
    needsRegion,
    scoped,
    setRegion,
    setGap,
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

type LayoutResult = ReturnType<typeof interpretDrawing>;

/** Grava o desenho na fachada (a atual ou uma nova) e, se pedido, guarda o mapeamento no perfil. */
function useApplyDxf(args: {
  project: Project;
  facade: Facade;
  isNew: boolean;
  nome: string;
  layout: LayoutResult | null;
  profileMap: Project['perfil']['dxf']['camadas'] | null;
}) {
  const { project, facade, isNew, nome, layout, profileMap } = args;
  const navigate = useNavigate();
  const update = useProjects((s) => s.update);
  const [error, setError] = useState('');
  const apply = async () => {
    if (!layout || !layout.ok) return;
    if (isNew && !nome.trim()) return setError('Informe o nome da fachada.');
    const impact = layoutImpact(facade, layout);
    const lost = describeLoss(impact);
    if (lost && !window.confirm(`Aplicar o desenho? ${lost} Isso não pode ser desfeito.`)) return;
    setError('');
    let changed = false;
    const ok = await update((p, now) => {
      // Sobre a fachada atual do projeto (outra aba pode ter mudado), não sobre a da conferência:
      // se ela sumiu ou o que se perde já não é o que o usuário confirmou, nada é gravado.
      const current = isNew ? facade : p.fachadas.find((f) => f.id === facade.id);
      if (!current || (!isNew && describeLoss(layoutImpact(current, layout)) !== lost)) {
        changed = true;
        return p;
      }
      const built = applyLayout(current, layout, newId);
      const named = isNew
        ? {
            ...built,
            nome: uniqueName(
              nome,
              p.fachadas.map((f) => f.nome),
              LIMITS.nome,
            ),
          }
        : built;
      const done = putFacade(p, named, now);
      return profileMap
        ? setProfile(done, { ...done.perfil, dxf: { camadas: profileMap } }, now)
        : done;
    });
    if (changed) setError('A fachada mudou depois da conferência. Confira de novo e aplique.');
    else if (ok) void navigate(P.geometria(project.id, facade.id));
  };
  return { apply, error };
}

/** Ajustes que quase nunca mudam: camadas, unidade, origem e o que guardar no perfil. */
function AdjustSection(props: {
  d: ReturnType<typeof useDxfDraft>;
  drawing: Drawing;
  /** O desenho já recortado pela região escolhida. */
  scoped: Drawing;
  open: boolean;
  saveMap: boolean;
  tooManyLayers: boolean;
  onSaveMap: (v: boolean) => void;
}) {
  const { d, drawing } = props;
  const [forced, setForced] = useState(false);
  return (
    <details
      open={props.open || forced}
      onToggle={(e) => setForced(e.currentTarget.open)}
      className="space-y-4"
    >
      <summary className="min-h-control cursor-pointer text-sm leading-[var(--spacing-control)]">
        Ajustar camadas, unidade e origem
      </summary>
      <div className="space-y-4">
        <LayerTable
          layers={drawingLayers(props.scoped)}
          drawing={props.scoped}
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
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={props.saveMap}
            onChange={(e) => props.onSaveMap(e.target.checked)}
          />
          Guardar este mapeamento de camadas no perfil do projeto
        </label>
        {props.saveMap && props.tooManyLayers && (
          <p className="text-sm text-attention">
            Um elemento passou de {MAX_LAYERS_PER_ELEMENT} camadas: o mapeamento não cabe no perfil
            e não será guardado (a importação continua valendo).
          </p>
        )}
      </div>
    </details>
  );
}

function DxfBody({ project, facade, isNew }: { project: Project; facade: Facade; isNew: boolean }) {
  const [saveMap, setSaveMap] = useState(true);
  const [nome, setNome] = useState(facade.nome);
  const d = useDxfDraft(project);
  const { drawing, layout } = d;
  const merged = mergeLayerMap(
    project.perfil.dxf.camadas,
    layerMapOf(d.mapping),
    new Set(d.mapping.keys()),
  );
  const tooManyLayers = DRAWING_ELEMENTS.some((e) => merged[e].length > MAX_LAYERS_PER_ELEMENT);
  const { apply, error } = useApplyDxf({
    project,
    facade,
    isNew,
    nome,
    layout,
    profileMap: saveMap && !tooManyLayers ? merged : null,
  });
  const needsAdjust = !d.unit || d.originBad || (layout !== null && !layout.ok);
  return (
    <Columns>
      <FileCard hasDrawing={!!drawing} error={d.error} onFile={d.onFile} />
      {drawing && (
        <>
          {(d.regions.length > 1 || d.region) && (
            <RegionCard
              drawing={drawing}
              regions={d.regions}
              selected={d.region}
              gap={d.gap}
              onGap={d.setGap}
              onSelect={d.setRegion}
            />
          )}
          {d.originBad && <ErrorText>Origem: informe um número, ou deixe vazio.</ErrorText>}
          {d.needsRegion && (
            <p className="text-sm text-attention">Marque no esboço a fachada que será importada.</p>
          )}
          {!d.unit && (
            <p className="text-sm text-attention">Escolha a unidade do desenho para continuar.</p>
          )}
          {layout && !layout.ok && <ErrorText>{layout.error}</ErrorText>}
          {layout?.ok && <LayoutPreview layout={layout} impact={layoutImpact(facade, layout)} />}
          <Card className="space-y-3">
            {isNew && (
              <Field label="Nome da nova fachada">
                <Input
                  value={nome}
                  maxLength={LIMITS.nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </Field>
            )}
            <ErrorText>{error}</ErrorText>
            <div>
              <Button disabled={layout?.ok !== true} onClick={() => void apply()}>
                {isNew ? 'Criar fachada' : 'Aplicar à fachada'}
              </Button>
            </div>
          </Card>
          <AdjustSection
            d={d}
            drawing={drawing}
            scoped={d.scoped ?? drawing}
            open={needsAdjust}
            saveMap={saveMap}
            tooManyLayers={tooManyLayers}
            onSaveMap={setSaveMap}
          />
        </>
      )}
    </Columns>
  );
}

/** Fachada nova ainda não gravada: nasce na aplicação do desenho, com a largura vinda dele. */
function NewDxfBody({ project }: { project: Project }) {
  const [draft] = useState(() =>
    newFacade({
      id: newId(),
      nome: `Fachada ${project.fachadas.length + 1}`,
      larguraMm: 1000,
      pontosMedicao: defaultPoints(project.perfil.levantamento.pontosMedicaoPadrao, newId),
    }),
  );
  return <DxfBody project={project} facade={draft} isNew />;
}

/** Importa a elevação da fachada de um DXF: o desenho vira a fachada (existente ou nova) de uma vez. */
export function DxfImportPage() {
  const { projectId, facadeId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const isNew = facadeId === NEW_FACADE;
  const facade = project?.fachadas.find((f) => f.id === facadeId);
  const back = project ? P.importar(project.id) : '/';
  if (!project || (!facade && !isNew)) {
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
      <PageHeader
        title={isNew ? 'Importar DXF · nova fachada' : `Importar DXF · ${facade?.nome ?? ''}`}
        back={back}
      />
      {facade ? (
        <DxfBody key={facade.id} project={project} facade={facade} isNew={false} />
      ) : (
        <NewDxfBody project={project} />
      )}
    </>
  );
}
