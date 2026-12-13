/**
 * Arquivo de projeto e de perfil (ADR 0003): envelope versionado em JSON, lido como entrada NÃO
 * CONFIÁVEL. Ordem: tamanho → profundidade → JSON.parse → envelope e versão → esquema estrito.
 * Só o objeto devolvido pelo esquema segue adiante; o JSON bruto nunca é reaproveitado.
 * As mensagens de recusa nunca repetem o conteúdo do arquivo.
 */
import type { z } from 'zod';
import { projectSchema, type Project } from './model';
import { migrateProject } from './measurement-points';
import { profileSchema, type Profile } from './profile';

export const PROJECT_FORMAT = 'fassad-projeto';
export const PROFILE_FORMAT = 'fassad-perfil';
/** Versão 2 (ADR 0021): fachadas com `pontosMedicao`. A versão 1 é lida e migrada. */
export const FORMAT_VERSION = 2;
/** Tamanho máximo do texto do arquivo (caracteres ≈ bytes): 20 MB. */
export const MAX_FILE_CHARS = 20 * 1024 * 1024;

/** Mensagem de recusa por tamanho, derivada do limite (a borda que lê o arquivo usa a mesma). */
export const FILE_TOO_LARGE = `O arquivo passa de ${MAX_FILE_CHARS / 1024 / 1024} MB.`;
/** Aninhamento máximo do JSON (o formato usa menos de 10 níveis). */
export const MAX_DEPTH = 32;

export type ReadResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Profundidade máxima de aninhamento, ignorando o conteúdo das strings. Para cedo no limite. */
export function jsonDepthExceeds(text: string, max: number): boolean {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (c === 92)
        i++; // barra invertida: pula o caractere escapado
      else if (c === 34) inString = false;
    } else if (c === 34) inString = true;
    else if (c === 123 || c === 91) {
      if (++depth > max) return true;
    } else if (c === 125 || c === 93) depth--;
  }
  return false;
}

const FIELD_LABEL: Record<string, string> = {
  fachadas: 'fachada',
  pavimentos: 'pavimento',
  arames: 'arame',
  pontos: 'ponto',
  vaos: 'vão',
  cenarios: 'cenário',
  poligono: 'vértice',
};

/** Onde está o problema, só com posições nas listas (nunca valores do arquivo). */
function describePath(path: ReadonlyArray<PropertyKey>): string {
  const parts: string[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const key = path[i];
    const next = path[i + 1];
    if (typeof key === 'string' && FIELD_LABEL[key] && typeof next === 'number') {
      parts.push(`${FIELD_LABEL[key]} ${next + 1}`);
      i++;
    }
  }
  const text = parts.join(' › ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function describeIssue(issue: z.core.$ZodIssue): string {
  const where = describePath(issue.path);
  const reason =
    issue.code === 'custom'
      ? issue.message
      : issue.code === 'unrecognized_keys'
        ? 'há um campo que o formato não conhece.'
        : issue.code === 'too_big'
          ? 'valor ou quantidade acima do limite.'
          : issue.code === 'too_small'
            ? 'valor ou quantidade abaixo do mínimo.'
            : 'valor em formato inválido.';
  return where ? `${where}: ${reason}` : reason;
}

function readEnvelope(text: string, format: string): ReadResult<unknown> {
  if (text.length > MAX_FILE_CHARS) return { ok: false, error: FILE_TOO_LARGE };
  if (jsonDepthExceeds(text, MAX_DEPTH)) {
    return { ok: false, error: 'O arquivo tem estrutura aninhada demais.' };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'O arquivo não é do Fassad.' };
  }
  const env = raw as Record<string, unknown>;
  if (env.formato !== format) return { ok: false, error: 'O arquivo não é do tipo esperado.' };
  if (typeof env.versao !== 'number' || !Number.isInteger(env.versao) || env.versao < 1) {
    return { ok: false, error: 'O arquivo não informa a versão do formato.' };
  }
  if (env.versao > FORMAT_VERSION) {
    return { ok: false, error: 'O arquivo foi gerado por uma versão mais nova do Fassad.' };
  }
  const keys = Object.keys(env);
  const payloadKey = format === PROJECT_FORMAT ? 'projeto' : 'perfil';
  if (keys.length !== 3 || !keys.includes(payloadKey)) {
    return { ok: false, error: 'O envelope do arquivo tem campos inesperados.' };
  }
  return { ok: true, value: env[payloadKey] };
}

function validate<T>(schema: z.ZodType<T>, value: unknown, what: string): ReadResult<T> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return { ok: true, value: parsed.data };
  const first = parsed.error.issues[0];
  return { ok: false, error: `${what} inválido. ${first ? describeIssue(first) : ''}`.trim() };
}

/** Lê o texto de um arquivo de projeto. */
export function readProjectFile(text: string): ReadResult<Project> {
  const env = readEnvelope(text, PROJECT_FORMAT);
  return env.ok ? validate(projectSchema, migrateProject(env.value), 'Projeto') : env;
}

/** Lê o texto de um arquivo de perfil avulso. */
export function readProfileFile(text: string): ReadResult<Profile> {
  const env = readEnvelope(text, PROFILE_FORMAT);
  return env.ok ? validate(profileSchema, env.value, 'Perfil') : env;
}

/** Confere um projeto já em memória ou vindo do armazenamento local (mesmo esquema do arquivo). */
export function checkProject(value: unknown): ReadResult<Project> {
  return validate(projectSchema, migrateProject(value), 'Projeto');
}

/** Confere um projeto alterado no app; a recusa explica por que a alteração não foi gravada. */
export function checkEdit(value: unknown): ReadResult<Project> {
  const r = validate(projectSchema, value, 'Projeto');
  return r.ok
    ? r
    : { ok: false, error: r.error.replace(/^Projeto inválido\./, 'Alteração não gravada.') };
}

/** Confere um perfil editado na interface. Devolve as mensagens por campo (caminho com pontos). */
export function profileErrors(value: unknown): Map<string, string> {
  const parsed = profileSchema.safeParse(value);
  const out = new Map<string, string>();
  if (parsed.success) return out;
  for (const issue of parsed.error.issues) {
    const key = issue.path.filter((k) => typeof k === 'string').join('.');
    if (!out.has(key)) {
      out.set(key, issue.code === 'custom' ? issue.message : 'Valor fora da faixa aceita.');
    }
  }
  return out;
}

export function writeProjectFile(project: Project): string {
  return JSON.stringify(
    { formato: PROJECT_FORMAT, versao: FORMAT_VERSION, projeto: project },
    null,
    2,
  );
}

export function writeProfileFile(profile: Profile): string {
  return JSON.stringify(
    { formato: PROFILE_FORMAT, versao: FORMAT_VERSION, perfil: profile },
    null,
    2,
  );
}

/** Nome neutro do arquivo exportado (sem nome de projeto, cliente ou obra). */
export function exportFileName(kind: 'projeto' | 'perfil', now: Date): string {
  return `fassad-${kind}-${now.toISOString().slice(0, 10)}.fassad.json`;
}
