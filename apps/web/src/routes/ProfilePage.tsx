import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useParams } from 'react-router';
import {
  exampleProfile,
  exportFileName,
  LIMITS,
  profileErrors,
  readProfileFile,
  setProfile,
  writeProfileFile,
  type Profile,
} from '@fassad/core';
import { Button, Card, Columns, ErrorText, Field, Input, PageHeader } from '../ui/kit';
import { downloadJson, readChosenFile } from '../ui/file';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { DefaultPointsCard } from './DefaultPointsCard';
import {
  draftFromProfile,
  profileFromDraft,
  PROFILE_GROUPS,
  type ProfileDraft,
} from './profile-fields';
import { P } from './paths';

const unitSuffix = (u: string) => (u ? ` (${u})` : '');

function ProfileGroups({
  draft,
  errors,
  set,
}: {
  draft: ProfileDraft;
  errors: Map<string, string>;
  set: (path: string) => (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  return PROFILE_GROUPS.map((g) => (
    <Card key={g.title} className="space-y-3">
      <h2>{g.title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {g.fields.map((f) => (
          <div key={f.path} className="space-y-1">
            <Field
              label={`${f.label}${unitSuffix(f.unit)}`}
              hint={f.optional ? `${f.hint ?? ''} Opcional.`.trim() : f.hint}
            >
              <Input
                inputMode="decimal"
                value={draft[f.path] ?? ''}
                aria-invalid={errors.has(f.path)}
                onChange={set(f.path)}
              />
            </Field>
            <ErrorText>{errors.get(f.path)}</ErrorText>
          </div>
        ))}
      </div>
    </Card>
  ));
}

function ProfileForm({ saved }: { saved: Profile }) {
  const update = useProjects((s) => s.update);
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFromProfile(saved));
  const [message, setMessage] = useState('');
  const [fileError, setFileError] = useState('');
  // Muda quando o rascunho é trocado por inteiro (arquivo, valores de exemplo): refaz a lista de pontos.
  const [loaded, setLoaded] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const candidate = useMemo(() => profileFromDraft(draft), [draft]);
  const errors = useMemo(() => profileErrors(candidate), [candidate]);
  const dirty = JSON.stringify(draftFromProfile(saved)) !== JSON.stringify(draft);
  const set = (path: string) => (e: ChangeEvent<HTMLInputElement>) => {
    setMessage('');
    setDraft((d) => ({ ...d, [path]: e.target.value }));
  };

  const replaceDraft = (p: Profile) => {
    setDraft(draftFromProfile(p));
    setLoaded((n) => n + 1);
  };

  const save = async () => {
    if (errors.size > 0) return;
    if (await update((p, now) => setProfile(p, candidate as Profile, now))) {
      setMessage('Perfil salvo. Os cálculos do projeto passam a usar estes valores.');
    }
  };
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const read = await readChosenFile(file);
    const parsed =
      'error' in read ? { ok: false as const, error: read.error } : readProfileFile(read.text);
    if (!parsed.ok) return setFileError(parsed.error);
    setFileError('');
    replaceDraft(parsed.value);
    setMessage('Perfil carregado do arquivo, ainda não aplicado: confira os valores e salve.');
  };

  return (
    <Columns>
      <Card className="space-y-3">
        <p className="text-sm text-attention">Valores de exemplo: confira a norma e o projeto.</p>
        <Field label="Nome do perfil">
          <Input value={draft.nome ?? ''} maxLength={LIMITS.nome} onChange={set('nome')} />
        </Field>
        <ErrorText>{errors.get('nome') ? 'Informe um nome de uma linha.' : ''}</ErrorText>
      </Card>
      <ProfileGroups draft={draft} errors={errors} set={set} />
      <DefaultPointsCard
        key={loaded}
        initial={draft.pontos ?? '[]'}
        error={errors.get('levantamento.pontosMedicaoPadrao')}
        onChange={(json) => {
          setMessage('');
          setDraft((d) => ({ ...d, pontos: json }));
        }}
      />
      <Card className="space-y-3">
        {message && <p className="text-sm text-positive">{message}</p>}
        <ErrorText>{fileError}</ErrorText>
        {!dirty && errors.size === 0 && !message && (
          <p className="text-sm ui-muted">Nenhuma alteração para salvar: edite um campo acima.</p>
        )}
        {errors.size > 0 && (
          <p className="text-sm text-attention">
            Corrija os campos marcados para salvar ({errors.size}).
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save()} disabled={!dirty || errors.size > 0}>
            Salvar perfil
          </Button>
          <Button variant="secondary" onClick={() => replaceDraft(exampleProfile())}>
            Voltar aos valores de exemplo
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              downloadJson(exportFileName('perfil', new Date()), writeProfileFile(saved))
            }
          >
            Exportar perfil
          </Button>
          <Button variant="secondary" onClick={() => fileInput.current?.click()}>
            Importar perfil
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-hidden
            tabIndex={-1}
            onChange={(e) => void onFile(e)}
          />
        </div>
      </Card>
    </Columns>
  );
}

export function ProfilePage() {
  const { projectId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const storeError = useProjects((s) => s.error);
  const back = project ? P.painel(project.id) : '/';
  if (!project) {
    return (
      <RouteMissing
        title="Perfil de parâmetros"
        back={back}
        loading={loading}
        message="Projeto não encontrado neste navegador."
      />
    );
  }
  return (
    <>
      <PageHeader title="Perfil de parâmetros" back={back} />
      <p className="text-sm text-slate-600 dark:text-slate-300">{project.nome}</p>
      <ErrorText>{storeError}</ErrorText>
      <ProfileForm key={project.id} saved={project.perfil} />
    </>
  );
}
