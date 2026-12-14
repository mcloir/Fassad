import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useProjects } from '../state/projects';
import { SideNav } from './SideNav';

/** Moldura de todas as telas: menu lateral recolhível e a tela ativa. */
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
    <div className="flex min-h-screen flex-col lg:flex-row">
      <SideNav />
      <main className="w-full min-w-0 flex-1 space-y-4 p-4 lg:px-6">
        <Outlet />
      </main>
    </div>
  );
}
