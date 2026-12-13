import { useState, type FormEvent, type ReactNode } from 'react';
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
import { useProjects } from '../state/projects';
import { newId } from '../state/ids';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { ExportCard } from './ExportCard';
import { FormCard } from './FormCard';
import { SurveyCard } from './SurveyCard';
import { QuantitiesPage } from './QuantitiesPage';
import { P } from './paths';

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

export function FacadesCard({ project }: { project: Project }) {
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
                to={P.geometria(project.id, f.id)}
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

/** Tela de uma aba do projeto: cabeçalho, avisos e o conteúdo, quando o projeto está aberto. */
function ProjectTab({
  title,
  children,
}: {
  title?: string;
  children: (project: Project) => ReactNode;
}) {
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
  return (
    <>
      <PageHeader title={title ?? project.nome} back="/" />
      {notice && <p className="text-sm text-attention">{notice}</p>}
      <ErrorText>{error}</ErrorText>
      {children(project)}
    </>
  );
}

/** Lista de fachadas com um link por fachada para a tela pedida. */
function FacadeLinks({
  project,
  title,
  hint,
  to,
}: {
  project: Project;
  title: string;
  hint: string;
  to: (facadeId: string) => string;
}) {
  return (
    <Card className="space-y-3">
      <h2>{title}</h2>
      <p className="text-xs ui-muted">{hint}</p>
      {project.fachadas.length === 0 ? (
        <Empty>
          Nenhuma fachada.{' '}
          <Link to={P.geometria(project.id)} className="font-medium text-accent">
            Cadastre na aba Geometria.
          </Link>
        </Empty>
      ) : (
        <ul className="-mx-1 divide-y divide-line">
          {project.fachadas.map((f) => (
            <li key={f.id}>
              <Link
                to={to(f.id)}
                className="block rounded-lg px-3 py-2 font-medium text-accent hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {f.nome}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function LinksCard({
  title,
  text,
  links,
}: {
  title: string;
  text: string;
  links: ReadonlyArray<{ to: string; label: string }>;
}) {
  return (
    <Card className="space-y-2">
      <h2>{title}</h2>
      <p className="text-sm">{text}</p>
      <div className="flex flex-wrap gap-2">
        {links.map((l) => (
          <LinkButton key={l.to} to={l.to} variant="secondary">
            {l.label}
          </LinkButton>
        ))}
      </div>
    </Card>
  );
}

/** Aba Painel: resumo do projeto e atalhos (os indicadores e as miniaturas chegam na Fase 3). */
export function DashboardTab() {
  return (
    <ProjectTab>
      {(project) => {
        const s = summarize(project);
        return (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {plural(s.fachadas, 'fachada', 'fachadas')} ·{' '}
              {plural(s.pavimentos, 'pavimento', 'pavimentos')} ·{' '}
              {plural(s.pontos, 'ponto', 'pontos')} ({plural(s.pontosMedidos, 'medido', 'medidos')})
            </p>
            <Columns>
              <FacadeLinks
                project={project}
                title="Fachadas"
                hint="Abre o mapa de espessura da fachada, na aba Decisão."
                to={(f) => P.decisao(project.id, f)}
              />
              <LinksCard
                title="Resultados"
                text="Os quantitativos de todas as fachadas ficam numa tela só; os cenários guardam as decisões."
                links={[
                  { to: P.relatorios(project.id), label: 'Ver quantitativos' },
                  { to: P.cenarios(project.id), label: 'Cenários e comparação' },
                ]}
              />
            </Columns>
          </>
        );
      }}
    </ProjectTab>
  );
}

/** Aba Importar: o que entra no projeto (geometria por DXF, arquivo de projeto, perfil). */
export function ImportTab() {
  return (
    <ProjectTab title="Importar arquivos">
      {(project) => (
        <Columns>
          <FacadeLinks
            project={project}
            title="Geometria por DXF"
            hint="Escolha a fachada que recebe o desenho."
            to={(f) => P.importarDxf(project.id, f)}
          />
          <LinksCard
            title="Arquivo de projeto"
            text="Abre um arquivo .fassad.json como projeto novo, com conferência antes de gravar."
            links={[{ to: '/importar', label: 'Importar arquivo de projeto' }]}
          />
          <LinksCard
            title="Medidas de campo"
            text="Planilhas e fotos de formulário são importadas na aba Formulários, junto da digitação."
            links={[{ to: P.formularios(project.id), label: 'Ir para Formulários' }]}
          />
        </Columns>
      )}
    </ProjectTab>
  );
}

/** Aba Geometria: fachadas, pavimentos, arames e pontos de medição. */
export function GeometryTab() {
  return (
    <ProjectTab title="Geometria">
      {(project) => (
        <Columns>
          <FacadesCard project={project} />
        </Columns>
      )}
    </ProjectTab>
  );
}

/** Aba Formulários: planilha-modelo, planilha preenchida, PDF e foto, e a grade de digitação. */
export function FormsTab() {
  return (
    <ProjectTab title="Formulários">
      {(project) => (
        <Columns>
          <SurveyCard project={project} />
          <FormCard project={project} />
        </Columns>
      )}
    </ProjectTab>
  );
}

/** Aba Decisão: o mapa de cada fachada, os cenários e a comparação. */
export function DecisionTab() {
  return (
    <ProjectTab title="Decisão">
      {(project) => (
        <Columns>
          <FacadeLinks
            project={project}
            title="Mapa e ajuste"
            hint="Mapa de espessura, ajuste do plano de acabamento e inspeção por ponto."
            to={(f) => P.decisao(project.id, f)}
          />
          <FacadeLinks
            project={project}
            title="Áreas de decisão"
            hint="Desenhe ou aceite áreas de corte, camada única e tela."
            to={(f) => P.areas(project.id, f)}
          />
          <LinksCard
            title="Cenários"
            text="Guardam as decisões (plano de acabamento e áreas) para comparar."
            links={[
              { to: P.cenarios(project.id), label: 'Cenários' },
              { to: P.comparar(project.id), label: 'Comparar' },
            ]}
          />
        </Columns>
      )}
    </ProjectTab>
  );
}

/** Aba Relatórios: quantitativos e exportações. */
export function ReportsTab() {
  const { projectId } = useParams();
  const { project } = useOpenProject(projectId);
  return (
    <>
      <QuantitiesPage />
      {project && <ExportCard project={project} />}
    </>
  );
}

/** Aba Projeto: renomear, exportar e excluir. */
export function ManageTab() {
  return (
    <ProjectTab title="Gerenciar o projeto">
      {(project) => (
        <Columns>
          <RenameCard key={project.nome} project={project} />
          <FileCard project={project} />
        </Columns>
      )}
    </ProjectTab>
  );
}
