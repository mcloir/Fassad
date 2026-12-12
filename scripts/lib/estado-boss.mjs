/**
 * Estado e travas do ciclo executor × BOSS (CLAUDE.md, "Travas"; ADR 0001).
 * Compartilhado por `gerar-evidencias.mjs` e `boss-registrar.mjs`.
 * Os limites vêm de `boss.config.json`, que só o dono do projeto altera.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STATE_DIR = join(ROOT, '.boss');
const STATE_FILE = join(STATE_DIR, 'estado.json');

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export const config = {
  porte: 'medio',
  maxRodadas: { pequeno: 3, medio: 5, grande: 8 },
  semProgresso: 2,
  exigirQuedaCriticaAlta: true,
  defeitoRepetido: 2,
  maxMinutos: 90,
  ...readJson(join(ROOT, 'boss.config.json'), {}),
};

export const readState = () => readJson(STATE_FILE, { rodada: 0, historico: [] });

export function writeState(state) {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

/** Limite de rodadas do porte da tarefa (escolhido na 1ª rodada). */
export function roundLimit(state, porteArg) {
  const chosen = state.porte ?? porteArg ?? config.porte;
  const porte = validPorte(chosen) ? chosen : 'medio';
  return { porte, max: config.maxRodadas[porte] };
}

/** Só os portes declarados no próprio `maxRodadas` (nunca chaves herdadas, como `constructor`). */
export const validPorte = (porte) =>
  typeof porte === 'string' &&
  Object.hasOwn(config.maxRodadas, porte) &&
  Number.isInteger(config.maxRodadas[porte]);

/**
 * Reinicia o ciclo para uma nova tarefa (só com liberação do usuário). O histórico anterior não é
 * apagado: vai para `anteriores`, com a data do reinício.
 */
export function resetState() {
  const old = readState();
  const anteriores = [
    ...(old.anteriores ?? []),
    ...(old.rodada > 0 || old.historico.length > 0
      ? [
          {
            reiniciadoEm: new Date().toISOString(),
            rodada: old.rodada,
            inicio: old.inicio,
            historico: old.historico,
          },
        ]
      : []),
  ];
  writeState({ rodada: 0, historico: [], anteriores });
}

/** As últimas n+1 rodadas registradas não reduziram `pick(h)`. */
function stalled(history, pick) {
  const n = config.semProgresso;
  const last = history.slice(-(n + 1));
  return n > 0 && last.length === n + 1 && last.slice(1).every((h, i) => pick(h) >= pick(last[i]));
}

function repeatedDefects(history) {
  const seen = new Map();
  for (const h of history) {
    for (const id of new Set(h.ids ?? [])) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  return [...seen].filter(([, k]) => k >= config.defeitoRepetido).map(([id]) => id);
}

/** Motivo para parar o ciclo, ou null. Só o usuário libera (`--nova-tarefa`). */
export function lockReason(state, porteArg) {
  const { porte, max } = roundLimit(state, porteArg);
  if (state.rodada >= max) return `limite de ${max} rodadas (porte ${porte}) atingido`;
  if (state.inicio) {
    const minutes = (Date.now() - Date.parse(state.inicio)) / 60000;
    if (minutes > config.maxMinutos) {
      return `teto de ${config.maxMinutos} minutos da tarefa estourado (${Math.round(minutes)} min)`;
    }
  }
  const done = state.historico.filter((h) => h.total !== undefined);
  if (stalled(done, (h) => h.total)) {
    return `${config.semProgresso} rodadas seguidas sem reduzir os defeitos apontados pelo BOSS`;
  }
  const ca = (h) => (h.criticas ?? 0) + (h.altas ?? 0);
  if (
    config.exigirQuedaCriticaAlta &&
    done.length > 0 &&
    ca(done.at(-1)) > 0 &&
    stalled(done, ca)
  ) {
    return `${config.semProgresso} rodadas seguidas sem reduzir os defeitos críticos e altos`;
  }
  const repeated = repeatedDefects(state.historico);
  if (repeated.length > 0) {
    return `defeito repetido em ${config.defeitoRepetido} rodadas: ${repeated.join(', ')}`;
  }
  return null;
}
