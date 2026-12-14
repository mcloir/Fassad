import { useState } from 'react';
import { NavLink, useLocation, useMatch } from 'react-router';
import { ChevronsLeft, Menu } from 'lucide-react';
import { P } from './paths';

const STORAGE_KEY = 'fassad:menu-aberto';

/** Seções do app, fora de um projeto. */
const APP_LINKS = [
  { to: '/', label: 'Projetos', end: true },
  { to: '/aparencia', label: 'Aparência', end: false },
] as const;

/** Abas do projeto (ADR 0020), na ordem do trabalho: do que entra ao que se decide e se entrega. */
function sectionsOf(id: string) {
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

/** As telas de projeto, fachada, perfil e importação pertencem à seção "Projetos". */
const inProjects = (path: string) => path.startsWith('/projetos') || path === '/importar';

const linkClass = (active: boolean) =>
  `relative flex min-h-control items-center rounded-lg px-3 text-sm ${
    active
      ? 'bg-accent/10 font-semibold text-accent'
      : 'text-slate-600 hover:bg-raised hover:text-accent dark:text-slate-300'
  }`;

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide ui-muted">
        {title}
      </p>
      {children}
    </div>
  );
}

/** Estado do menu: aberto por padrão, lembra a escolha do usuário neste navegador. */
function useMenuOpen() {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const toggle = () =>
    setOpen((v) => {
      try {
        localStorage.setItem(STORAGE_KEY, v ? '0' : '1');
      } catch {
        /* sem armazenamento: vale só nesta sessão */
      }
      return !v;
    });
  return [open, toggle] as const;
}

/**
 * Menu lateral recolhível (como no Cronian): o app no alto e, dentro de um projeto, as seções dele. O botão
 * recolhe e reabre; a escolha fica gravada. Em telas estreitas o menu vem acima do conteúdo.
 */
export function SideNav() {
  const { pathname } = useLocation();
  const [open, toggle] = useMenuOpen();
  const projectId = useMatch('/projetos/:projectId/*')?.params.projectId;
  return (
    <>
      {!open && (
        <div className="shrink-0 border-b border-line bg-surface p-2 lg:h-screen lg:w-14 lg:border-b-0 lg:border-r">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={false}
            aria-controls="menu-lateral"
            title="Mostrar o menu"
            className="ui-icon-btn"
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
            <span className="sr-only">Mostrar o menu</span>
          </button>
        </div>
      )}
      <nav
        id="menu-lateral"
        aria-label="Menu principal"
        className={`w-full shrink-0 space-y-2 border-b border-line bg-surface p-2 lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-r ${open ? '' : 'hidden'}`}
      >
        <div className="flex items-center justify-between px-1">
          <span className="px-2 font-semibold">Fassad</span>
          <button
            type="button"
            onClick={toggle}
            className="ui-icon-btn"
            title="Ocultar o menu"
            aria-label="Ocultar o menu"
          >
            <ChevronsLeft className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>
        <Group title="App">
          {APP_LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                linkClass(isActive && (l.to !== '/' || !inProjects(pathname) || pathname === '/'))
              }
            >
              {l.label}
            </NavLink>
          ))}
        </Group>
        {projectId && (
          <Group title="Projeto">
            {sectionsOf(projectId).map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={'end' in t ? t.end : false}
                className={({ isActive }) => linkClass(isActive)}
              >
                {t.label}
              </NavLink>
            ))}
          </Group>
        )}
      </nav>
    </>
  );
}
