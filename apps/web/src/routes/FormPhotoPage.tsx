import { useRef, useState, type ChangeEvent } from 'react';
import { useParams } from 'react-router';
import { sortedFloors, sortedWires, type Facade, type Project } from '@fassad/core';
import { Card, Empty, ErrorText, PageHeader } from '../ui/kit';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { FormReview, type PhotoRow } from './FormReview';
import { Button } from '../ui/kit';
import {
  boxInk,
  buildFormLayout,
  crop,
  findMarkers,
  otsu,
  rectify,
  union,
  type FormPage,
} from '@fassad/forms';
import { decodePhoto, grayToUrl } from '../ui/photo';

const PPM = 6;

/** Identificador da folha lido do QR: `fassad:1:<projeto>:<fachada>:<folha>:<total>:<código>`. */
function parseQr(
  text: string | null,
): { project: string; facade: string; index: number; code: string } | null {
  const m = /^fassad:1:([\w-]{1,64}):([\w-]{1,64}):(\d{1,3}):(\d{1,3}):([0-9a-z]{8})$/.exec(
    text ?? '',
  );
  return m ? { project: m[1]!, facade: m[2]!, index: Number(m[3]), code: m[5]! } : null;
}

const rowLabel = (f: Facade, key: string, page: FormPage): string => {
  const field = page.fields.find((x) => x.key === key)!;
  const wire = sortedWires(f).find((w) => w.id === field.wireId)?.rotulo ?? '?';
  if (field.kind === 'dist') return `${wire}: distância ao arame anterior`;
  const floor = sortedFloors(f).find((p) => p.id === field.floorId)?.nome ?? '?';
  return `${wire} · ${floor} · ${field.base === 'estrutura' ? 'estrutura' : 'alvenaria'}`;
};

/** Linhas da conferência de uma folha: recorte, tinta por caixa e valor anterior. */
function rowsFromPhoto(f: Facade, page: FormPage, flat: ReturnType<typeof rectify>): PhotoRow[] {
  if (!flat) return [];
  const thr = otsu(flat.data);
  return page.fields.map((field) => ({
    key: field.key,
    label: rowLabel(f, field.key, page),
    digits: field.digits,
    image: grayToUrl(crop(flat, union(field.boxes), PPM)),
    ink: field.boxes.map((b) => boxInk(flat, b, PPM, thr).state),
    expectedMm: field.expectedMm,
  }));
}

function usePhotoImport(project: Project, facade: Facade) {
  const layout = buildFormLayout({ projectId: project.id, facade, profile: project.perfil });
  const [rows, setRows] = useState<Map<string, PhotoRow>>(new Map());
  const [sheets, setSheets] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [manualSheet, setManualSheet] = useState(1);
  const [manualCode, setManualCode] = useState('');
  const pages = layout.ok ? layout.pages : [];
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const photo = await decodePhoto(file);
      if ('error' in photo) return setError(photo.error);
      const markers = findMarkers(photo.gray);
      if (!markers.ok) return setError(markers.error);
      const qr = parseQr(photo.qr);
      if (photo.qr && (!qr || qr.project !== project.id || qr.facade !== facade.id)) {
        return setError('Esta folha não é deste projeto e fachada.');
      }
      const page = pages.find((p) => p.index === (qr ? qr.index : manualSheet));
      if (!page) return setError('A folha não existe no formulário atual desta fachada.');
      const code = qr ? qr.code : manualCode.trim().toLowerCase();
      if (code !== page.fingerprint) {
        return setError(
          qr
            ? 'Formulário desatualizado: arames ou pavimentos mudaram. Emita o formulário de novo.'
            : 'O código digitado não confere com a folha escolhida. Confira o código impresso no cabeçalho.',
        );
      }
      const flat = rectify(photo.gray, markers.corners, PPM);
      if (!flat) return setError('Não foi possível corrigir a perspectiva da foto.');
      setRows(
        (old) =>
          new Map([...old, ...rowsFromPhoto(facade, page, flat).map((r) => [r.key, r] as const)]),
      );
      setSheets((s) => (s.includes(page.index) ? s : [...s, page.index].sort((a, b) => a - b)));
    } finally {
      setBusy(false);
    }
  };
  return {
    layoutError: layout.ok ? '' : layout.error,
    pages,
    rows,
    sheets,
    error,
    busy,
    manualSheet,
    manualCode,
    setManualCode,
    setManualSheet,
    onFile,
    reset: () => {
      setRows(new Map());
      setSheets([]);
    },
  };
}

/** Importação por foto do formulário de campo: leitura dos marcadores e conferência obrigatória. */
export function FormPhotoPage() {
  const { projectId, facadeId } = useParams();
  const { project } = useOpenProject(projectId);
  const back = projectId ? `/projetos/${projectId}` : '/';
  const facade = project?.fachadas.find((f) => f.id === facadeId);
  if (!project || !facade) {
    return (
      <>
        <PageHeader title="Importar foto do formulário" back={back} />
        <Card>
          <Empty>Fachada não encontrada.</Empty>
        </Card>
      </>
    );
  }
  return <PhotoBody project={project} facade={facade} back={back} />;
}

function PhotoBody({ project, facade, back }: { project: Project; facade: Facade; back: string }) {
  const imp = usePhotoImport(project, facade);
  const input = useRef<HTMLInputElement>(null);
  const [revision, setRevision] = useState(() => useProjects.getState().current?.revision ?? -1);
  const [saved, setSaved] = useState('');
  const total = imp.pages.length;
  return (
    <>
      <PageHeader title={`Foto do formulário: ${facade.nome}`} back={back} />
      <Card className="mb-4 space-y-3">
        <p className="text-sm">
          Fotografe cada folha inteira, de frente e com boa luz, com os quatro quadrados pretos dos
          cantos visíveis. A foto é lida só neste navegador e não é guardada. Os dígitos não são
          reconhecidos sozinhos: você digita cada valor olhando o recorte.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {total > 0 && (
            <>
              <label className="flex items-center gap-2 text-sm">
                Folha e código, se a foto não tiver QR legível
                <select
                  className="ui-field h-control"
                  value={imp.manualSheet}
                  onChange={(e) => imp.setManualSheet(Number(e.target.value))}
                >
                  {imp.pages.map((p) => (
                    <option key={p.index} value={p.index}>
                      {p.index} de {total}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm">
                Código da folha (impresso no cabeçalho)
                <input
                  className="ui-field h-control w-28"
                  value={imp.manualCode}
                  maxLength={8}
                  onChange={(e) => imp.setManualCode(e.target.value)}
                />
              </label>
            </>
          )}
          <Button
            variant="secondary"
            disabled={imp.busy || total === 0}
            onClick={() => input.current?.click()}
          >
            {imp.busy ? 'Lendo a foto…' : 'Escolher foto ou tirar foto'}
          </Button>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            aria-hidden
            tabIndex={-1}
            onChange={(e) => void imp.onFile(e)}
          />
        </div>
        <ErrorText>{imp.error || imp.layoutError}</ErrorText>
        {imp.sheets.length > 0 && (
          <p className="text-xs ui-muted">
            Folhas lidas: {imp.sheets.join(', ')} de {total}.
          </p>
        )}
      </Card>
      {saved && imp.rows.size === 0 && (
        <Card>
          <p role="status" className="text-sm text-positive">
            {saved}
          </p>
        </Card>
      )}
      {imp.rows.size > 0 && (
        <FormReview
          project={project}
          facade={facade}
          rows={[...imp.rows.values()]}
          revision={revision}
          onDone={(m) => {
            imp.reset();
            setRevision(useProjects.getState().current?.revision ?? -1);
            setSaved(m);
          }}
        />
      )}
    </>
  );
}
