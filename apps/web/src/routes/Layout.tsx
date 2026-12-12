import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useProjects } from '../state/projects';

const LINKS = [
  { to: '/', label: 'Projetos', end: true },
  { to: '/espessura', label: 'Espessura', end: false },
  { to: '/aparencia', label: 'Aparência', end: false },
] as const;

/** As telas de projeto, fachada, perfil e importação pertencem à seção "Projetos". */
const inProjects = (path: string) => path.startsWith('/projetos') || path === '/importar';

/** Moldura de todas as telas: barra superior com o nome do app e a navegação. */
export function Layout() {
  const status = useProjects((s) => s.status);
  const load = useProjects((s) => s.load);
  const clearMessages = useProjects((s) => s.clearMessages);
  const { pathname } = useLocation();
  useEffect(() => {
    if (status === 'idle') void load();
  }, [status, load]);
  // Erro e aviso valem para a tela em que aconteceram.
  useEffect(() => clearMessages(), [pathname, clearMessages]);

  return (
    <>
      <header className="border-b border-line bg-surface">
        <nav
          aria-label="Principal"
          className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-1 px-4"
        >
          <span className="mr-3 py-2 font-semibold">Fassad</span>
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `flex min-h-control items-center rounded-lg px-3 text-sm font-medium ${
                  isActive || (l.to === '/' && inProjects(pathname))
                    ? 'bg-accent/10 text-accent'
                    : 'text-slate-600 hover:text-accent dark:text-slate-300'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <Outlet />
      </main>
    </>
  );
}
