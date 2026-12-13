import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  exportFileName,
  facadeHeightMm,
  LIMITS,
  defaultPoints,
  newFacade,
  putFacade,
  renameProject,
  summarize,
  writeProjectFile,
  type Project,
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
} from '../ui/kit';
import { downloadJson } from '../ui/file';
import { formatM, parseMToMm, plural } from '../ui/units';
import { formatMm } from '../ui/format';
import { useProjects } from '../state/projects';
import { newId } from '../state/ids';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { ExportCard } from './ExportCard';
import { FormCard } from './FormCard';
import { SurveyCard } from './SurveyCard';

function RenameCard({ project }: { project: Project }) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState(project.nome);
  const [error, setError] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return setError('Informe o nome do projeto.');
    setError('');
    await update((p, now) => renameProject(p, nome, now));
  };
  return (
    <Card>
      <form
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => void save(e)}
        noValidate
      >
        <div className="min-w-0 flex-1">
          <Field label="Nome do projeto">
            <Input value={nome} maxLength={LIMITS.nome} onChange={(e) => setNome(e.target.value)} />
          </Field>
        </div>
        <Button type="submit" variant="secondary" disabled={nome.trim() === project.nome}>
          Renomear
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function FacadesCard({ project }: { project: Project }) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState('');
  const [largura, setLargura] = useState('');
  const [error, setError] = useState('');
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const larguraMm = parseMToMm(largura);
    if (!nome.trim()) return setError('Informe o nome da fachada.');
    if (larguraMm === null || larguraMm <= 0) return setError('Informe a largura em metros.');
    setError('');
    const facade = newFacade({
      id: newId(),
      nome,
      larguraMm,
      pontosMedicao: defaultPoints(project.perfil.levantamento.pontosMedicaoPadrao, newId),
    });
    if (await update((p, now) => putFacade(p, facade, now))) {
      setNome('');
      setLargura('');
    }
  };
  return (
    <Card className="space-y-3">
      <h2>Fachadas</h2>
      {project.fachadas.length === 0 ? (
        <Empty>Nenhuma fachada. Cadastre a primeira abaixo.</Empty>
      ) : (
        <ul className="-mx-1 divide-y divide-line">
          {project.fachadas.map((f) => (
            <li key={f.id}>
              <Link
                to={`/projetos/${project.id}/fachadas/${f.id}`}
                className="block rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="block font-medium text-accent">{f.nome}</span>
                <span className="block text-xs ui-muted">
                  {formatM(f.larguraMm)} de largura · {formatM(facadeHeightMm(f))} de altura ·{' '}
                  {plural(f.pavimentos.length, 'pavimento', 'pavimentos')} ·{' '}
                  {plural(f.arames.length, 'arame', 'arames')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => void add(e)} noValidate>
        <div className="min-w-40 flex-1">
          <Field label="Nome da nova fachada">
            <Input value={nome} maxLength={LIMITS.nome} onChange={(e) => setNome(e.target.value)} />
          </Field>
        </div>
        <div className="w-32">
          <Field label="Largura (m)">
            <Input
              inputMode="decimal"
              value={largura}
              onChange={(e) => setLargura(e.target.value)}
            />
          </Field>
        </div>
        <Button type="submit">Adicionar fachada</Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function ResultsCard({ project }: { project: Project }) {
  return (
    <Card className="space-y-2">
      <h2>Mapa e quantitativos</h2>
      <p className="text-sm">
        O mapa de espessura de cada fachada está na tela da fachada ("Ver mapa"). Os quantitativos
        de todas as fachadas ficam numa tela só.
      </p>
      <div className="flex flex-wrap gap-2">
        <LinkButton to={`/projetos/${project.id}/quantitativos`} variant="secondary">
          Ver quantitativos
        </LinkButton>
        <LinkButton to={`/projetos/${project.id}/cenarios`} variant="secondary">
          Cenários e comparação
        </LinkButton>
      </div>
    </Card>
  );
}

function ProfileCard({ project }: { project: Project }) {
  const c = project.perfil.camadas;
  return (
    <Card className="space-y-2">
      <h2>Perfil de parâmetros</h2>
      <p className="text-sm">
        {project.perfil.nome}: camada de {formatMm(c.minimaMm)} a {formatMm(c.maximaMm)}, total até{' '}
        {formatMm(c.totalMaximaMm)}, valor de partida padrão de{' '}
        {formatMm(project.perfil.partida.padraoMm)}.
      </p>
      <Link to={`/projetos/${project.id}/perfil`} className="text-sm font-medium text-accent">
        Ver e editar o perfil
      </Link>
    </Card>
  );
}

function FileCard({ project }: { project: Project }) {
  const navigate = useNavigate();
  const remove = useProjects((s) => s.remove);
  const exportFile = () =>
    downloadJson(exportFileName('projeto', new Date()), writeProjectFile(project));
  const del = async () => {
    if (!window.confirm('Excluir este projeto deste navegador? Isso não pode ser desfeito.'))
      return;
    await remove(project.id);
    void navigate('/');
  };
  return (
    <Card className="space-y-3">
      <h2>Arquivo do projeto</h2>
      <p className="text-xs ui-muted">
        O arquivo exportado leva o nome do projeto, das fachadas e as observações digitadas. Envie
        só a quem pode ver este projeto.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={exportFile}>
          Exportar arquivo
        </Button>
        <Button variant="danger" onClick={() => void del()}>
          Excluir projeto
        </Button>
      </div>
    </Card>
  );
}

export function ProjectPage() {
  const { projectId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const error = useProjects((s) => s.error);
  const notice = useProjects((s) => s.notice);

  if (!project) {
    return (
      <RouteMissing
        title="Projeto"
        back="/"
        loading={loading}
        message="Projeto não encontrado neste navegador."
        loadingMessage="Carregando o projeto…"
      />
    );
  }
  const s = summarize(project);
  return (
    <>
      <PageHeader title={project.nome} back="/" />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {plural(s.fachadas, 'fachada', 'fachadas')} ·{' '}
        {plural(s.pavimentos, 'pavimento', 'pavimentos')} · {plural(s.pontos, 'ponto', 'pontos')} (
        {plural(s.pontosMedidos, 'medido', 'medidos')})
      </p>
      {notice && <p className="text-sm text-attention">{notice}</p>}
      <ErrorText>{error}</ErrorText>
      <Columns>
        <RenameCard key={project.nome} project={project} />
        <FacadesCard project={project} />
        <SurveyCard project={project} />
        <FormCard project={project} />
        <ExportCard project={project} />
        <ResultsCard project={project} />
        <ProfileCard project={project} />
        <FileCard project={project} />
      </Columns>
    </>
  );
}
