import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import {
  acceptAuto,
  autoAreas,
  AREA_TYPES,
  facadeHeightMm,
  putArea,
  putFacade,
  removeArea,
  type Area,
  type AreaType,
  type AutoArea,
  type AutoAreas,
  type Facade,
  type Project,
  entryOrDefault,
  putScenario,
  putScenarioFacade,
  scenarioFacade,
} from '@fassad/core';
import { Button, Card, Empty, ErrorText, PageHeader, Segmented } from '../ui/kit';
import { formatM, formatM2, plural } from '../ui/units';
import { newId } from '../state/ids';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { useFacadeSurface } from './useSurface';
import { AreaEditor, AREA_STYLE } from './AreaEditor';
import { AreaDetail, AreaList } from './AreaPanels';
import { MeshCard } from './MeshCard';

type Pt = { xMm: number; yMm: number };

/**
 * Aplica uma edição de áreas à fachada atual do projeto (não à da tela: outra aba pode ter mudado).
 * Num cenário (ADR 0009), as áreas editadas são as do cenário, não as da fachada.
 */
function useFacadeEdit(facadeId: string, scenarioId: string | undefined) {
  const update = useProjects((s) => s.update);
  return (edit: (f: Facade) => Facade) =>
    update((p, now) => {
      const cur = p.fachadas.find((f) => f.id === facadeId);
      if (!cur) return p;
      if (!scenarioId) return putFacade(p, edit(cur), now);
      const sc = p.cenarios.find((c) => c.id === scenarioId);
      if (!sc) return p;
      const entry = entryOrDefault(sc, facadeId);
      const next = edit({ ...cur, areas: entry.areas });
      return putScenario(p, putScenarioFacade(sc, { ...entry, areas: next.areas }), now);
    });
}

function DrawBar({
  drawing,
  type,
  onType,
  onStart,
  onUndo,
  onFinish,
  onCancel,
}: {
  drawing: Pt[] | null;
  type: AreaType;
  onType: (t: AreaType) => void;
  onStart: () => void;
  onUndo: () => void;
  onFinish: () => void;
  onCancel: () => void;
}) {
  if (!drawing) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Tipo da nova área"
          value={type}
          options={AREA_TYPES.map((t) => ({ value: t, label: AREA_STYLE[t].label }))}
          onChange={onType}
        />
        <Button onClick={onStart}>Desenhar área</Button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-sm">
        Clique no desenho para marcar cada vértice ({plural(drawing.length, 'ponto', 'pontos')}).
        São precisos pelo menos 3.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={drawing.length < 3} onClick={onFinish}>
          Concluir área
        </Button>
        <Button variant="secondary" disabled={drawing.length === 0} onClick={onUndo}>
          Desfazer último ponto
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

const TYPE_ORDER: Record<AreaType, number> = { corte: 0, tela: 1, cheia: 2 };

/** Faixa do retângulo em metros, para distinguir regiões de mesma área. */
function bounds(a: AutoArea) {
  const xs = a.poligono.map((p) => p.xMm);
  const ys = a.poligono.map((p) => p.yMm);
  const range = (v: number[]) => `${formatM(Math.min(...v))} a ${formatM(Math.max(...v))}`;
  return `x ${range(xs)} · y ${range(ys)}`;
}

/** Regiões por relevância: corte primeiro, depois tela, depois cheia; maiores antes. */
const rankAuto = (auto: AutoArea[]) =>
  [...auto].sort((a, b) => TYPE_ORDER[a.tipo] - TYPE_ORDER[b.tipo] || b.areaM2 - a.areaM2);

const LIST_MAX = 12;
const DRAW_MAX = 40;

function AutoList({ ranked, onAccept }: { ranked: AutoArea[]; onAccept: (a: AutoArea) => void }) {
  const top = ranked.slice(0, LIST_MAX);
  return (
    <ul className="space-y-1">
      {top.map((a, i) => (
        <li key={i} className="flex min-h-control items-center justify-between gap-3 text-sm">
          <span className="min-w-0">
            {AREA_STYLE[a.tipo].label} · {formatM2(a.areaM2)}
            <span className="block text-xs ui-muted">{bounds(a)}</span>
          </span>
          <Button variant="secondary" onClick={() => onAccept(a)}>
            Aceitar
          </Button>
        </li>
      ))}
      {ranked.length > top.length && (
        <li className="text-xs ui-muted">
          Lista com {LIST_MAX} de {ranked.length} regiões, por tipo e tamanho; o desenho mostra as{' '}
          {Math.min(DRAW_MAX, ranked.length)} primeiras.
        </li>
      )}
    </ul>
  );
}

function AutoCard({
  show,
  onToggle,
  error,
  auto,
  onAccept,
}: {
  show: boolean;
  onToggle: () => void;
  error: string;
  auto: AutoAreas | null;
  onAccept: (a: AutoArea) => void;
}) {
  return (
    <Card className="space-y-3">
      <h2>Regiões automáticas</h2>
      <p className="text-xs ui-muted">
        A classificação por espessura vira regiões retangulares (uma simplificação). Aceite uma para
        editá-la como área desenhada.
      </p>
      <Button variant="secondary" onClick={onToggle} aria-pressed={show}>
        {show ? 'Ocultar regiões automáticas' : 'Mostrar regiões automáticas'}
      </Button>
      <ErrorText>{error}</ErrorText>
      {auto?.truncated && (
        <p className="text-sm text-attention">
          Havia regiões demais: só as maiores foram mantidas.
        </p>
      )}
      {auto && <AutoList ranked={rankAuto(auto.areas)} onAccept={onAccept} />}
    </Card>
  );
}

/** Ações de gravação das áreas: editar, concluir o desenho e aceitar região automática. */
function useAreaActions(c: {
  facade: Facade;
  drawing: Pt[] | null;
  type: AreaType;
  setDrawing: (d: Pt[] | null) => void;
  setSelectedId: (id: string | null) => void;
  setDetailError: (m: string) => void;
  scenarioId: string | undefined;
}) {
  const edit = useFacadeEdit(c.facade.id, c.scenarioId);
  const change = async (a: Area): Promise<string> => {
    const ok = await edit((f) => putArea(f, a));
    c.setDetailError(ok ? '' : 'Não foi possível gravar: confira os vértices.');
    return ok ? '' : 'Valor inválido.';
  };
  const finish = async () => {
    if (!c.drawing || c.drawing.length < 3) return;
    const nome = `${AREA_STYLE[c.type].label} ${c.facade.areas.length + 1}`;
    const id = newId();
    const area: Area = {
      id,
      nome,
      tipo: c.type,
      origem: 'manual',
      travado: false,
      poligono: c.drawing,
    };
    if (await edit((f) => ({ ...f, areas: [...f.areas, area] }))) {
      c.setDrawing(null);
      c.setSelectedId(id);
    }
  };
  const accept = async (a: AutoArea) => {
    const id = newId();
    if (await edit((f) => acceptAuto(f, a, id))) c.setSelectedId(id);
  };
  const remove = (areaId: string) => edit((f) => removeArea(f, areaId));
  return { change, finish, accept, remove };
}

/** Estado de interface da tela de áreas: seleção, desenho em curso, tipo novo e regiões automáticas. */
function useAreasUi() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<Pt[] | null>(null);
  const [type, setType] = useState<AreaType>('tela');
  const [showAuto, setShowAuto] = useState(false);
  const [detailError, setDetailError] = useState('');
  const selectFromList = (id: string) => {
    setDrawing(null);
    setDetailError('');
    setSelectedId(id);
  };
  return {
    selectFromList,
    selectedId,
    setSelectedId,
    drawing,
    setDrawing,
    type,
    setType,
    showAuto,
    setShowAuto,
    detailError,
    setDetailError,
  };
}

function AreasBody({
  project,
  facade,
  scenarioId,
}: {
  project: Project;
  facade: Facade;
  scenarioId: string | undefined;
}) {
  const storeError = useProjects((s) => s.error);
  const built = useFacadeSurface(project, facade);
  const ui = useAreasUi();
  const { selectedId, setSelectedId, drawing, setDrawing, type, setType } = ui;
  const { showAuto, setShowAuto, detailError, setDetailError } = ui;

  const auto = useMemo(
    () => (showAuto && built && 'surface' in built ? autoAreas(built.surface) : null),
    [showAuto, built],
  );
  const drawn = useMemo(() => rankAuto(auto?.areas ?? []).slice(0, DRAW_MAX), [auto]);
  const selected = facade.areas.find((a) => a.id === selectedId) ?? null;
  const confirmDelete = (a: Area) => {
    if (!window.confirm(`Excluir a área "${a.nome}"? Isso não pode ser desfeito.`)) return;
    void remove(a.id);
    setSelectedId(null);
  };

  const { change, finish, accept, remove } = useAreaActions({
    facade,
    drawing,
    type,
    setDrawing,
    setSelectedId,
    setDetailError,
    scenarioId,
  });

  return (
    <>
      <Card className="space-y-3">
        <h2>Áreas de corte, cheia e tela</h2>
        <DrawBar
          drawing={drawing}
          type={type}
          onType={setType}
          onStart={() => {
            setSelectedId(null);
            setDrawing([]);
          }}
          onUndo={() => setDrawing((d) => (d ? d.slice(0, -1) : d))}
          onFinish={() => void finish()}
          onCancel={() => setDrawing(null)}
        />
        <AreaEditor
          facade={facade}
          auto={drawn}
          selectedId={selectedId}
          drawing={drawing}
          onSelect={setSelectedId}
          onAddPoint={(p) => setDrawing((d) => (d ? [...d, p] : d))}
          onMoveVertex={(id, i, p) => {
            const a = facade.areas.find((x) => x.id === id);
            if (a) void change({ ...a, poligono: a.poligono.map((v, k) => (k === i ? p : v)) });
          }}
          onAccept={(a) => void accept(a)}
        />
        <p className="text-xs ui-muted">
          Corte: traço longo e hachura. Cheia: contorno liso. Tela: traço curto e hachura. Contorno
          pontilhado fino: região automática da classificação. Fachada de{' '}
          {formatM(facade.larguraMm)} × {formatM(facadeHeightMm(facade))}.
        </p>
        <ErrorText>{storeError}</ErrorText>
      </Card>
      <Card className="space-y-3">
        <h2>Áreas da fachada</h2>
        <AreaList areas={facade.areas} selectedId={selectedId} onSelect={ui.selectFromList} />
      </Card>
      {selected && (
        <AreaDetail
          key={selected.id}
          area={selected}
          error={detailError}
          onChange={(a) => {
            void change(a);
            return '';
          }}
          onDelete={() => confirmDelete(selected)}
        />
      )}
      <AutoCard
        show={showAuto}
        onToggle={() => setShowAuto((v) => !v)}
        error={built && 'error' in built ? built.error : ''}
        auto={auto}
        onAccept={(a) => void accept(a)}
      />
      {built && 'mesh' in built && <MeshCard title="Tela desta fachada" mesh={built.mesh} />}
    </>
  );
}

export function AreasPage() {
  const { projectId, facadeId, scenarioId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const base = project?.fachadas.find((f) => f.id === facadeId);
  const scenario = scenarioId ? project?.cenarios.find((c) => c.id === scenarioId) : undefined;
  const facade = useMemo(
    () => (base && scenarioId && scenario ? scenarioFacade(base, scenario) : base),
    [base, scenarioId, scenario],
  );
  const missing = !project || !base || !facade || (scenarioId !== undefined && !scenario);
  const back = !project
    ? '/'
    : scenario
      ? `/projetos/${project.id}/cenarios`
      : `/projetos/${project.id}/fachadas/${facadeId}`;
  if (missing) {
    return (
      <>
        <PageHeader title="Áreas" back={back} />
        <Card>
          <Empty>
            {loading ? 'Carregando…' : 'Fachada ou cenário não encontrado neste projeto.'}
          </Empty>
        </Card>
      </>
    );
  }
  const where = scenario ? ` · cenário ${scenario.nome}` : '';
  return (
    <>
      <PageHeader title={`Áreas da fachada ${facade.nome}${where}`} back={back} />
      <AreasBody project={project} facade={facade} scenarioId={scenarioId} />
    </>
  );
}
