import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  exportFileName,
  facadeHeightMm,
  LIMITS,
  copyFacade,
  defaultPoints,
  newFacade,
  uniqueName,
  putFacade,
  renameProject,
  writeProjectFile,
  surveyProgress,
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
import { DashboardView } from './DashboardTab';
import { NEW_FACADE, P } from './paths';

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

/** Linha de uma fachada: o link para a geometria e o botão que a copia. */
function FacadeRow({
  project,
  facade: f,
  onCopy,
}: {
  project: Project;
  facade: Project['fachadas'][number];
  onCopy: (f: Project['fachadas'][number]) => void;
}) {
  return (
    <li className="flex items-center gap-2">
      <Link
        to={P.geometria(project.id, f.id)}
        className="block min-w-0 flex-1 rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <span className="block font-medium text-accent">{f.nome}</span>
        <span className="block text-xs ui-muted">
          {formatM(f.larguraMm)} de largura · {formatM(facadeHeightMm(f))} de altura ·{' '}
          {plural(f.pavimentos.length, 'pavimento', 'pavimentos')} ·{' '}
          {plural(f.arames.length, 'arame', 'arames')}
        </span>
      </Link>
      <Button
        variant="secondary"
        aria-label={`Copiar a fachada ${f.nome}`}
        onClick={() => onCopy(f)}
      >
        Copiar
      </Button>
    </li>
  );
}

export function FacadesCard({ project }: { project: Project }) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState('');
  const [largura, setLargura] = useState('');
  const [comMedidas, setComMedidas] = useState(false);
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
  const copy = async (source: Project['fachadas'][number]) => {
    if (project.fachadas.length >= LIMITS.fachadas) {
      return setError(`O projeto já tem o máximo de ${LIMITS.fachadas} fachadas.`);
    }
    setError('');
    const copia = copyFacade(source, {
      id: newId(),
      nome: uniqueName(
        source.nome,
        project.fachadas.map((f) => f.nome),
        LIMITS.nome,
      ),
      newId,
      comMedidas,
    });
    await update((p, now) => putFacade(p, copia, now));
  };
  return (
    <Card className="space-y-3">
      <h2>Fachadas</h2>
      {project.fachadas.length === 0 ? (
        <Empty>Nenhuma fachada. Cadastre a primeira abaixo.</Empty>
      ) : (
        <>
          <ul className="-mx-1 divide-y divide-line">
            {project.fachadas.map((f) => (
              <FacadeRow key={f.id} project={project} facade={f} onCopy={(x) => void copy(x)} />
            ))}
          </ul>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={comMedidas}
              onChange={(e) => setComMedidas(e.target.checked)}
            />
            <span>
              Ao copiar, levar também as medidas e as áreas de decisão. Sem marcar, a cópia leva só
              a estrutura (pavimentos, arames, vãos e pontos de medição) para medir de novo.
            </span>
          </label>
        </>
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
      <PageHeader title={title ?? project.nome} />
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
  extra,
}: {
  project: Project;
  title: string;
  hint: string;
  to: (facadeId: string) => string;
  /** Ação acima da lista (ex.: criar a fachada a partir do arquivo). */
  extra?: { to: string; label: string };
}) {
  return (
    <Card className="space-y-3">
      <h2>{title}</h2>
      <p className="text-xs ui-muted">{hint}</p>
      {extra && (
        <div>
          <LinkButton to={extra.to} variant="primary">
            {extra.label}
          </LinkButton>
        </div>
      )}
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
      <p className="text-sm ui-muted">{text}</p>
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

/** Aba Painel: indicadores do projeto (ver DashboardView). */
export function DashboardTab() {
  return <ProjectTab>{(project) => <DashboardView project={project} />}</ProjectTab>;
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
            hint="Crie uma fachada nova a partir do desenho, ou atualize uma que já existe."
            to={(f) => P.importarDxf(project.id, f)}
            extra={{
              to: P.importarDxf(project.id, NEW_FACADE),
              label: 'Nova fachada a partir do DXF',
            }}
          />
          <FacadeLinks
            project={project}
            title="Geometria por modelo 3D (OBJ)"
            hint="Escolha as superfícies do modelo que formam a fachada. No SketchUp, exporte como OBJ."
            to={(f) => P.importarModelo(project.id, f)}
            extra={{
              to: P.importarModelo(project.id, NEW_FACADE),
              label: 'Nova fachada a partir do modelo 3D',
            }}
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

/** Fachada da aba Decisão: andamento do levantamento e os dois caminhos (mapa e áreas). */
function DecisionRow({
  project,
  facade,
}: {
  project: Project;
  facade: Project['fachadas'][number];
}) {
  const p = surveyProgress({ fachadas: [facade] });
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
      <div className="min-w-[8rem] flex-1">
        <p className="font-medium">{facade.nome}</p>
        <p className="text-xs ui-muted">
          {p.total === 0 ? 'Sem pontos a medir' : `${p.measured} de ${p.total} pontos medidos`}
        </p>
      </div>
      <div className="flex gap-2">
        <LinkButton to={P.decisao(project.id, facade.id)} variant="secondary">
          Mapa e ajuste
        </LinkButton>
        <LinkButton to={P.areas(project.id, facade.id)} variant="secondary">
          Áreas de decisão
        </LinkButton>
      </div>
    </li>
  );
}

/** Aba Decisão: por fachada, o mapa com o ponto crítico e as áreas; e os cenários. */
export function DecisionTab() {
  return (
    <ProjectTab title="Decisão">
      {(project) => (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card className="space-y-2">
            <h2>Fachadas</h2>
            <p className="text-sm ui-muted">
              Mapa de espessura, ponto crítico e ajuste do plano; áreas de corte, camada única e
              tela.
            </p>
            {project.fachadas.length === 0 ? (
              <Empty>Nenhuma fachada. Cadastre na aba Geometria.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {project.fachadas.map((f) => (
                  <DecisionRow key={f.id} project={project} facade={f} />
                ))}
              </ul>
            )}
          </Card>
          <LinksCard
            title="Cenários"
            text="Guardam as decisões (plano de acabamento e áreas) de todas as fachadas para comparar."
            links={[
              { to: P.cenarios(project.id), label: 'Abrir cenários' },
              { to: P.comparar(project.id), label: 'Comparar dois cenários' },
            ]}
          />
        </div>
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
