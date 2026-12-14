import { Navigate, Outlet, useLocation, useParams } from 'react-router';
import { useOpenProject } from './useOpenProject';
import { legacyTarget } from './paths';

/** Endereço antigo vira o novo (mantendo a consulta); outro endereço é "não encontrado". */
export function LegacyRedirect({ notFound }: { notFound: React.ReactNode }) {
  const { pathname, search } = useLocation();
  const target = legacyTarget(pathname);
  return target ? <Navigate to={`${target}${search}`} replace /> : notFound;
}

/** Moldura das telas de um projeto: nome do projeto acima da tela ativa (as seções ficam no menu lateral). */
export function ProjectLayout() {
  const { projectId } = useParams();
  const { project } = useOpenProject(projectId);
  if (!projectId) return <Outlet />;
  return (
    <>
      {project && <p className="text-sm font-medium">{project.nome}</p>}
      <Outlet />
    </>
  );
}
