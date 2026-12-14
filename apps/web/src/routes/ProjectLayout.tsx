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
  const { pathname } = useLocation();
  // A tela do mapa ocupa a janela desde o topo e já mostra o nome do projeto no resumo.
  const fullScreen = /\/decisao\/(?!comparar$|cenarios$)[^/]+\/?$/.test(pathname);
  const { project } = useOpenProject(projectId);
  if (!projectId) return <Outlet />;
  return (
    <>
      {project && !fullScreen && <p className="text-sm font-medium">{project.nome}</p>}
      <Outlet />
    </>
  );
}
