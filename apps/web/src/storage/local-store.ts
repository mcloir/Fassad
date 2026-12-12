/**
 * Armazenamento local no navegador (ADR 0003): IndexedDB, banco `fassad`, depósitos `projetos`
 * (registro { id, revisao, projeto }) e `preferencias` (registro único). Cada gravação é uma
 * transação. O que é lido passa pelo mesmo esquema do arquivo de projeto antes de ser usado.
 *
 * É o único lugar do app que conhece o IndexedDB: um app Android futuro troca este adaptador.
 */
import { checkProject, type Project } from '@fassad/core';
import { nextRevision } from './revision';

export interface StoredProject {
  project: Project;
  revision: number;
}

export interface Preferences {
  tema: string;
  modo: string;
}

const DB_NAME = 'fassad';
const DB_VERSION = 1;
const PROJECTS = 'projetos';
const PREFS = 'preferencias';
const PREFS_KEY = 'usuario';

export class StorageUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageUnavailableError';
  }
}

let opening: Promise<IDBDatabase> | null = null;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('transação cancelada'));
  });
}

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new StorageUnavailableError('Este navegador não oferece armazenamento local.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECTS))
        db.createObjectStore(PROJECTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(PREFS)) db.createObjectStore(PREFS);
    };
    req.onblocked = () =>
      reject(
        new StorageUnavailableError(
          'O armazenamento local está ocupado por outra aba do Fassad. Feche as outras abas e recarregue.',
        ),
      );
    req.onsuccess = () => {
      const db = req.result;
      // Outra aba vai atualizar o banco: esta fecha a conexão e reabre na próxima operação.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    req.onerror = () =>
      reject(new StorageUnavailableError('Não foi possível abrir o armazenamento local.'));
  });
  opening.catch(() => {
    opening = null;
  });
  return opening;
}

interface ProjectRecord {
  id: string;
  revisao: number;
  projeto: unknown;
}

/** Registro lido do banco, conferido pelo esquema; registro inválido é ignorado. */
function toStored(rec: ProjectRecord | undefined): StoredProject | null {
  if (!rec || !Number.isInteger(rec.revisao)) return null;
  const checked = checkProject(rec.projeto);
  return checked.ok ? { project: checked.value, revision: rec.revisao } : null;
}

export async function listProjects(): Promise<StoredProject[]> {
  const db = await open();
  const recs = await request<ProjectRecord[]>(
    db.transaction(PROJECTS).objectStore(PROJECTS).getAll(),
  );
  return recs.map(toStored).filter((s): s is StoredProject => s !== null);
}

export async function getProject(id: string): Promise<StoredProject | null> {
  const db = await open();
  const rec = await request<ProjectRecord | undefined>(
    db.transaction(PROJECTS).objectStore(PROJECTS).get(id),
  );
  return toStored(rec);
}

/**
 * Grava o projeto numa transação única, conferindo a revisão (null = criar). Devolve a nova
 * revisão. Lança `StaleRevisionError` se outra aba gravou antes.
 */
export async function saveProject(project: Project, expected: number | null): Promise<number> {
  const db = await open();
  const tx = db.transaction(PROJECTS, 'readwrite');
  const store = tx.objectStore(PROJECTS);
  const finished = done(tx);
  const current = await request<ProjectRecord | undefined>(store.get(project.id));
  let revision: number;
  try {
    revision = nextRevision(current ? current.revisao : null, expected);
  } catch (e) {
    tx.abort();
    await finished.catch(() => {});
    throw e;
  }
  store.put({ id: project.id, revisao: revision, projeto: project } satisfies ProjectRecord);
  await finished;
  return revision;
}

export async function deleteProject(id: string): Promise<void> {
  const db = await open();
  const tx = db.transaction(PROJECTS, 'readwrite');
  tx.objectStore(PROJECTS).delete(id);
  await done(tx);
}

export async function readPreferences(): Promise<Preferences | null> {
  const db = await open();
  const v = await request<unknown>(db.transaction(PREFS).objectStore(PREFS).get(PREFS_KEY));
  if (typeof v !== 'object' || v === null) return null;
  const { tema, modo } = v as Record<string, unknown>;
  return typeof tema === 'string' && typeof modo === 'string' ? { tema, modo } : null;
}

export async function savePreferences(prefs: Preferences): Promise<void> {
  const db = await open();
  const tx = db.transaction(PREFS, 'readwrite');
  tx.objectStore(PREFS).put({ tema: prefs.tema, modo: prefs.modo }, PREFS_KEY);
  await done(tx);
}

/** Apaga todos os dados locais do Fassad neste navegador (projetos e preferências). */
export async function wipeAll(): Promise<void> {
  const db = await open();
  const tx = db.transaction([PROJECTS, PREFS], 'readwrite');
  tx.objectStore(PROJECTS).clear();
  tx.objectStore(PREFS).clear();
  await done(tx);
}

/** Erro de gravação em texto para a tela (cota cheia, banco indisponível), sem detalhes técnicos. */
export function storageErrorMessage(e: unknown): string {
  if (e instanceof Error && e.name === 'StaleRevisionError') return e.message;
  if (e instanceof StorageUnavailableError) return e.message;
  if (e instanceof DOMException && e.name === 'QuotaExceededError') {
    return 'Sem espaço no armazenamento do navegador. Exporte e exclua projetos antigos.';
  }
  return 'Não foi possível gravar no armazenamento local.';
}
