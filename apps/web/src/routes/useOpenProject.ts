import { useEffect, useState } from 'react';
import type { Project } from '@fassad/core';
import { useProjects } from '../state/projects';

/** Abre o projeto do endereço e informa se ainda está carregando ou se não existe. */
export function useOpenProject(id: string | undefined): {
  project: Project | null;
  loading: boolean;
} {
  const open = useProjects((s) => s.open);
  const current = useProjects((s) => s.current);
  // Último id cuja abertura terminou (achando ou não o projeto).
  const [settled, setSettled] = useState<string | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    if (id) void open(id).finally(() => alive && setSettled(id));
    return () => {
      alive = false;
    };
  }, [id, open]);
  const project = current && current.project.id === id ? current.project : null;
  return { project, loading: !project && settled !== id };
}
