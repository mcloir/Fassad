import { useState } from 'react';
import { useParams } from 'react-router';
import {
  duplicateScenario,
  newScenario,
  putScenario,
  removeScenario,
  suggestScenario,
  uniqueName,
  type Project,
  type Scenario,
} from '@fassad/core';
import {
  Button,
  Card,
  Columns,
  Empty,
  ErrorText,
  Field,
  Input,
  LinkButton,
  PageHeader,
  Workspace,
} from '../ui/kit';
import { newId } from '../state/ids';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { ScenarioFacadeCard } from './ScenarioPanels';
import { ORIGIN_LABEL } from './scenario-labels';
import { P } from './paths';

function NewScenarioCard({
  project,
  onCreated,
}: {
  project: Project;
  onCreated: (id: string) => void;
}) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const names = project.cenarios.map((c) => c.nome);
  const create = async () => {
    const id = newId();
    const label = uniqueName(nome.trim() || 'Cenário', names);
    if (await update((p, now) => putScenario(p, newScenario(p, { id, nome: label }), now))) {
      setNome('');
      onCreated(id);
    }
  };
  const suggest = async () => {
    const id = newId();
    const r = suggestScenario(project, {
      id,
      nome: uniqueName('Plano ótimo sugerido', names),
      newId,
    });
    if (!r.ok) return setError(r.error);
    setError('');
    setNotes(
      r.value.notes.map((n) => {
        const f = project.fachadas.find((x) => x.id === n.facadeId);
        return `${f?.nome ?? ''}: ${n.text}`;
      }),
    );
    if (await update((p, now) => putScenario(p, r.value.scenario, now))) onCreated(id);
  };
  return (
    <Card className="space-y-3">
      <h2>Novo cenário</h2>
      <div className="max-w-sm">
        <Field label="Nome">
          <Input value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void create()} disabled={project.fachadas.length === 0}>
          Criar a partir do levantamento
        </Button>
        <Button
          variant="secondary"
          onClick={() => void suggest()}
          disabled={project.fachadas.length === 0}
        >
          Sugerir plano ótimo
        </Button>
      </div>
      <p className="text-xs ui-muted">
        O cenário parte do levantamento (deslocamento zero, áreas da fachada copiadas). A sugestão
        usa os pesos e a faixa de deslocamento do perfil e vira um cenário que você aceita ou
        ajusta.
      </p>
      <ErrorText>{error}</ErrorText>
      {notes.length > 0 && (
        <ul className="space-y-1 text-sm">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ScenarioRow({
  project,
  scenario,
  selected,
  onSelect,
}: {
  project: Project;
  scenario: Scenario;
  selected: boolean;
  onSelect: () => void;
}) {
  const update = useProjects((s) => s.update);
  const copy = async () => {
    const id = newId();
    const nome = uniqueName(
      scenario.nome,
      project.cenarios.map((c) => c.nome),
    );
    if (await update((p, now) => putScenario(p, duplicateScenario(scenario, { id, nome }), now))) {
      onSelect();
    }
  };
  const del = async () => {
    if (!window.confirm(`Excluir o cenário "${scenario.nome}"? Isso não pode ser desfeito.`))
      return;
    await update((p, now) => removeScenario(p, scenario.id, now));
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`min-h-control min-w-0 flex-1 rounded-lg border px-3 text-left text-sm ${
          selected
            ? 'border-accent bg-accent/10'
            : 'border-line hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <span className="break-words font-medium">{scenario.nome}</span>
        <span className="block text-xs ui-muted">{ORIGIN_LABEL[scenario.origem]}</span>
      </button>
      <Button variant="secondary" onClick={() => void copy()}>
        Duplicar
      </Button>
      <Button variant="danger" onClick={() => void del()}>
        Excluir
      </Button>
    </li>
  );
}

function ScenarioDetail({ project, scenario }: { project: Project; scenario: Scenario }) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState(scenario.nome);
  const [obs, setObs] = useState(scenario.observacao);
  const save = () =>
    update((p, now) => {
      const sc = p.cenarios.find((c) => c.id === scenario.id);
      return sc ? putScenario(p, { ...sc, nome: nome.trim() || sc.nome, observacao: obs }, now) : p;
    });
  return (
    <Columns>
      <Card className="space-y-3">
        <h2>Cenário</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome">
            <Input
              value={nome}
              maxLength={120}
              onChange={(e) => setNome(e.target.value)}
              onBlur={() => void save()}
            />
          </Field>
          <Field label="Observação">
            <Input
              value={obs}
              maxLength={500}
              onChange={(e) => setObs(e.target.value)}
              onBlur={() => void save()}
            />
          </Field>
        </div>
        <LinkButton to={P.comparar(project.id, `?a=${scenario.id}`)} variant="secondary">
          Comparar com o levantamento
        </LinkButton>
      </Card>
      {project.fachadas.map((f) => (
        <ScenarioFacadeCard
          key={`${scenario.id}:${f.id}`}
          project={project}
          scenario={scenario}
          facade={f}
        />
      ))}
    </Columns>
  );
}

export function ScenariosPage() {
  const { projectId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const storeError = useProjects((s) => s.error);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const back = project ? P.decisao(project.id) : '/';
  if (!project) {
    return (
      <RouteMissing
        title="Cenários"
        back={back}
        loading={loading}
        message="Projeto não encontrado neste navegador."
      />
    );
  }
  const selected = project.cenarios.find((c) => c.id === selectedId) ?? null;
  return (
    <>
      <PageHeader
        title="Cenários"
        back={back}
        action={
          <LinkButton to={P.comparar(project.id)} variant="secondary">
            Comparar
          </LinkButton>
        }
      />
      <ErrorText>{storeError}</ErrorText>
      <Workspace
        main={
          selected ? (
            <ScenarioDetail key={selected.id} project={project} scenario={selected} />
          ) : (
            <Card>
              <Empty>Escolha um cenário na lista para ver e editar.</Empty>
            </Card>
          )
        }
        aside={
          <>
            <NewScenarioCard project={project} onCreated={setSelectedId} />
            <Card className="space-y-3">
              <h2>Cenários do projeto</h2>
              {project.cenarios.length === 0 ? (
                <Empty>Nenhum cenário ainda. Crie um acima.</Empty>
              ) : (
                <ul className="space-y-2">
                  {project.cenarios.map((c) => (
                    <ScenarioRow
                      key={c.id}
                      project={project}
                      scenario={c}
                      selected={c.id === selectedId}
                      onSelect={() => setSelectedId(c.id)}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </>
        }
      />
    </>
  );
}
