/**
 * Estado dos projetos: lista, projeto aberto e importação pendente de conferência. Toda alteração
 * passa pelo esquema do `core` antes de ser gravada; a gravação confere a revisão e avisa as
 * outras abas pelo `BroadcastChannel` (ADR 0003).
 */
import { create } from 'zustand';
import { checkEdit, checkProject, syntheticProject, uniqueName, type Project } from '@fassad/core';
import {
  deleteProject,
  getProject,
  listProjects,
  saveProject,
  storageErrorMessage,
  wipeAll,
} from '../storage/local-store';

interface Current {
  project: Project;
  revision: number;
}

interface ProjectsState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string;
  /** Aviso não bloqueante (ex.: o projeto foi recarregado porque outra aba gravou). */
  notice: string;
  projects: Project[];
  current: Current | null;
  /** Projeto lido de um arquivo, à espera da confirmação do usuário. Nada foi gravado ainda. */
  pendingImport: Project | null;
  load: () => Promise<void>;
  open: (id: string) => Promise<Project | null>;
  /** Grava um projeto novo (criado, de exemplo ou importado) e devolve o id gravado. */
  create: (project: Project) => Promise<string | null>;
  /** Aplica uma alteração ao projeto aberto; devolve false se não gravou (inválido ou conflito). */
  update: (change: (p: Project, now: Date) => Project) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
  wipe: () => Promise<void>;
  setPendingImport: (p: Project | null) => void;
  clearMessages: () => void;
}

const newId = () => crypto.randomUUID();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('fassad');

type Message = { tipo: 'gravado' | 'excluido'; id: string; revisao: number };
const announce = (m: Message) => channel?.postMessage(m);

export const useProjects = create<ProjectsState>((set, get) => ({
  status: 'idle',
  error: '',
  notice: '',
  projects: [],
  current: null,
  pendingImport: null,

  load: async () => {
    set({ status: 'loading', error: '' });
    try {
      const all = await listProjects();
      const projects = all
        .map((s) => s.project)
        .sort(
          (a, b) =>
            b.atualizadoEm.localeCompare(a.atualizadoEm) || a.nome.localeCompare(b.nome, 'pt-BR'),
        );
      set({ status: 'ready', projects });
    } catch (e) {
      set({ status: 'error', error: storageErrorMessage(e) });
    }
  },

  open: async (id) => {
    if (get().current?.project.id === id) return get().current!.project;
    try {
      const stored = await getProject(id);
      set({ current: stored, error: '' });
      return stored?.project ?? null;
    } catch (e) {
      set({ error: storageErrorMessage(e) });
      return null;
    }
  },

  create: async (project) => {
    // Id sempre novo: importar o mesmo arquivo duas vezes gera duas cópias, nunca sobrescreve.
    // Nome repetido ganha "(cópia)", para a lista distinguir os projetos.
    const names = get().projects.map((p) => p.nome);
    const copy: Project = { ...project, id: newId(), nome: uniqueName(project.nome, names) };
    const checked = checkProject(copy);
    if (!checked.ok) {
      set({ error: checked.error });
      return null;
    }
    try {
      const revision = await saveProject(checked.value, null);
      announce({ tipo: 'gravado', id: copy.id, revisao: revision });
      set({ current: { project: checked.value, revision }, error: '' });
      await get().load();
      return copy.id;
    } catch (e) {
      set({ error: storageErrorMessage(e) });
      return null;
    }
  },

  update: async (change) => {
    const cur = get().current;
    if (!cur) return false;
    const checked = checkEdit(change(cur.project, new Date()));
    if (!checked.ok) {
      set({ error: checked.error });
      return false;
    }
    try {
      const revision = await saveProject(checked.value, cur.revision);
      announce({ tipo: 'gravado', id: checked.value.id, revisao: revision });
      set({ current: { project: checked.value, revision }, error: '' });
      return true;
    } catch (e) {
      set({ error: storageErrorMessage(e) });
      await reloadCurrent(cur.project.id);
      return false;
    }
  },

  remove: async (id) => {
    try {
      await deleteProject(id);
      announce({ tipo: 'excluido', id, revisao: 0 });
      if (get().current?.project.id === id) set({ current: null });
      await get().load();
    } catch (e) {
      set({ error: storageErrorMessage(e) });
    }
  },

  wipe: async () => {
    try {
      await wipeAll();
      set({ current: null, projects: [], pendingImport: null });
      await get().load();
    } catch (e) {
      set({ error: storageErrorMessage(e) });
    }
  },

  setPendingImport: (p) => set({ pendingImport: p, error: '' }),
  clearMessages: () => set({ error: '', notice: '' }),
}));

async function reloadCurrent(id: string) {
  const stored = await getProject(id).catch(() => null);
  useProjects.setState({ current: stored });
}

/** Projeto de exemplo com dados sintéticos (o id é trocado na gravação). */
export const exampleProject = () => syntheticProject({ id: 'exemplo', now: new Date() });

channel?.addEventListener('message', (event: MessageEvent<Message>) => {
  const m = event.data;
  const { current } = useProjects.getState();
  void useProjects.getState().load();
  if (!current || current.project.id !== m.id) return;
  if (m.tipo === 'excluido') {
    useProjects.setState({ current: null, notice: 'Este projeto foi excluído em outra aba.' });
  } else if (m.revisao > current.revision) {
    void reloadCurrent(m.id).then(() =>
      useProjects.setState({ notice: 'O projeto foi alterado em outra aba e foi recarregado.' }),
    );
  }
});
