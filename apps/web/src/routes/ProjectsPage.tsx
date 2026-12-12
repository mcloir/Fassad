import { useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { readProjectFile, summarize, syntheticProject, type Project } from '@fassad/core';
import { Button, Card, Empty, ErrorText, PageHeader, SearchInput, Toolbar } from '../ui/kit';
import { readChosenFile } from '../ui/file';
import { formatDateTime, plural } from '../ui/units';
import { useProjects } from '../state/projects';

/** Pesquisa sem acento nem caixa: "edificio" acha "Edifício". */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function ProjectRow({ project }: { project: Project }) {
  const s = summarize(project);
  return (
    <li>
      <Link
        to={`/projetos/${project.id}`}
        className="block rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <span className="block font-medium text-accent">{project.nome}</span>
        <span className="block text-xs ui-muted">
          {plural(s.fachadas, 'fachada', 'fachadas')} · {plural(s.pontos, 'ponto', 'pontos')} (
          {plural(s.pontosMedidos, 'medido', 'medidos')}) · alterado em{' '}
          {formatDateTime(project.atualizadoEm)}
        </span>
      </Link>
    </li>
  );
}

function useImport() {
  const navigate = useNavigate();
  const setPendingImport = useProjects((s) => s.setPendingImport);
  const [error, setError] = useState('');
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const read = await readChosenFile(file);
    if ('error' in read) return setError(read.error);
    const parsed = readProjectFile(read.text);
    if (!parsed.ok) return setError(parsed.error);
    setError('');
    setPendingImport(parsed.value);
    void navigate('/importar');
  };
  return { error, onFile };
}

export function ProjectsPage() {
  const { status, error, projects, create } = useProjects();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const imp = useImport();
  const shown = projects.filter((p) => fold(p.nome).includes(fold(query)));

  const createExample = async () => {
    // Dados sintéticos de `samples/`; o id é trocado na gravação.
    const id = await create(syntheticProject({ id: 'exemplo', now: new Date() }));
    if (id) void navigate(`/projetos/${id}`);
  };

  return (
    <>
      <PageHeader
        title="Projetos"
        action={
          <Link
            to="/projetos/novo"
            className="flex min-h-control items-center rounded-lg bg-accent px-4 text-sm font-medium text-on-accent hover:brightness-110"
          >
            Novo projeto
          </Link>
        }
      />
      <Toolbar>
        <SearchInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
          placeholder="Pesquisar projetos"
          aria-label="Pesquisar projetos"
        />
        <Button variant="secondary" onClick={() => fileInput.current?.click()}>
          Importar arquivo
        </Button>
        <Button variant="secondary" onClick={() => void createExample()}>
          Criar projeto de exemplo
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => void imp.onFile(e)}
        />
      </Toolbar>
      <ErrorText>{imp.error || error}</ErrorText>
      <Card>
        {status === 'loading' || status === 'idle' ? (
          <Empty>Carregando projetos…</Empty>
        ) : projects.length === 0 ? (
          <Empty>
            Nenhum projeto ainda. Crie um projeto novo, importe um arquivo .fassad.json ou crie o
            projeto de exemplo, com dados sintéticos.
          </Empty>
        ) : shown.length === 0 ? (
          <Empty>Nenhum projeto com esse nome.</Empty>
        ) : (
          <ul className="-mx-1 divide-y divide-line">
            {shown.map((p) => (
              <ProjectRow key={p.id} project={p} />
            ))}
          </ul>
        )}
      </Card>
      <p className="text-xs ui-muted">
        Os projetos ficam só neste navegador, sem criptografia. Exporte o arquivo do projeto para
        guardar uma cópia ou levar para outra máquina.
      </p>
    </>
  );
}
