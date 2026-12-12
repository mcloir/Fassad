/**
 * Limites de leitura de planilha (ADR 0004). Arquivo importado é entrada não confiável: tudo é
 * conferido antes de alocar, e as mensagens nunca repetem o conteúdo do arquivo.
 */
import type { ReadResult } from '@fassad/core';

export const MAX_ROWS = 100_001;
export const MAX_COLS = 50;
export const MAX_CELL_CHARS = 1_000;
export const MAX_CELLS = 1_000_000;

export const fail = <T>(error: string): ReadResult<T> => ({ ok: false, error });

export const TOO_BIG =
  'A planilha passa dos limites (100.000 linhas, 50 colunas ou 1.000 caracteres por célula).';

/** Texto que o Excel leria como fórmula: começa com TAB, CR ou LF, ou com = + - @ depois de espaços. */
const FORMULA = /^[\t\r\n]|^[\s\p{Cc}]*[=+\-@]/u;

/** Precisa de apóstrofo: é fórmula, ou já começa com apóstrofo(s) seguidos de fórmula (ida e volta). */
const needsQuote = (text: string): boolean =>
  FORMULA.test(text) || (text.startsWith("'") && needsQuote(text.slice(1)));

/** Neutraliza fórmula em toda célula de texto escrita (CSV e XLSX): apóstrofo na frente. */
export const neutralize = (text: string) => (needsQuote(text) ? `'${text}` : text);

/** Desfaz só o que `neutralize` fez: `unneutralize(neutralize(x)) === x` para todo texto `x`. */
export const unneutralize = (text: string) =>
  text.startsWith("'") && needsQuote(text.slice(1)) ? text.slice(1) : text;
