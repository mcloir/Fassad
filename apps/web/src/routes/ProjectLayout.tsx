import { Navigate, Outlet, useLocation, useParams } from 'react-router';
import { TabNav } from '../ui/kit';
import { useOpenProject } from './useOpenProject';
import { legacyTarget, P } from './paths';

/** Abas do projeto (ADR 0020), na ordem do trabalho: do que entra ao que se decide e se entrega. */
function tabsOf(id: string) {
  return [
    { to: P.painel(id), label: 'Painel', end: true },
    { to: P.importar(id), label: 'Importar' },
    { to: P.geometria(id), label: 'Geometria' },
    { to: P.formularios(id), label: 'Formulários' },
    { to: P.decisao(id), label: 'Decisão' },
    { to: P.relatorios(id), label: 'Relatórios' },
    { to: P.parametros(id), label: 'Parâmetros' },
    { to: P.projeto(id), label: 'Projeto' },
  ] as const;
}

/** Endereço antigo vira o novo (mantendo a consulta); outro endereço é "não encontrado". */
export function LegacyRedirect({ notFound }: { notFound: React.ReactNode }) {
  const { pathname, search } = useLocation();
  const target = legacyTarget(pathname);
  return target ? <Navigate to={`${target}${search}`} replace /> : notFound;
}

/** Moldura das telas de um projeto: nome do projeto e as abas acima da tela ativa. */
export function ProjectLayout() {
  const { projectId } = useParams();
  const { project } = useOpenProject(projectId);
  if (!projectId) return <Outlet />;
  return (
    <>
      {project && <p className="text-sm font-medium">{project.nome}</p>}
      <TabNav label="Seções do projeto" tabs={tabsOf(projectId)} />
      <Outlet />
    </>
  );
}
