/**
 * XML mínimo para SpreadsheetML (ADR 0004). Escrita: uma única função de escape. Leitura: tokenizador
 * linear de passagem única, sem recursão nem entidades externas, com limites de profundidade, de
 * atributo e de texto. Só o subconjunto que o XLSX usa; o resto é recusado ou pulado.
 */
import type { ReadResult } from '@fassad/core';
import { fail } from './limits';

// ---------------------------------------------------------------- escrita

/**
 * Caracteres a remover antes de escrever: controles (menos TAB, LF, CR), substitutos soltos (no modo
 * `u`, `\p{Cs}` só casa substituto sem par) e U+FFFE/U+FFFF.
 */
const INVALID_XML = /(?![\t\n\r])\p{Cc}|\p{Cs}|[\uFFFE\uFFFF]/gu;

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

/** Escapa texto de nó ou de atributo; remove o que o XML 1.0 não aceita. */
export const escapeXml = (text: string) =>
  text.replace(INVALID_XML, '').replace(/[&<>"']/g, (c) => ESCAPES[c]!);

// ---------------------------------------------------------------- leitura

export const MAX_DEPTH = 32;
const MAX_ATTR_CHARS = 1_000;
const MAX_TAG_CHARS = 16_000;
export const MAX_TEXT_CHARS = 32_767;

export interface XmlHandler {
  open: (name: string, attrs: Map<string, string>, selfClosing: boolean) => void;
  close: (name: string) => void;
  text: (text: string) => void;
}

const BAD_XML = 'A planilha tem um XML que o Fassad não aceita.';
const FORBIDDEN = /<!doctype|<!entity|<!\[cdata\[/i;
const NAME = /^[A-Za-z_][\w.:-]*$/;

function decodeEntities(raw: string): string | null {
  let bad = false;
  const out = raw.replace(/&([^;&\s]{1,10});|&/g, (whole, ent: string | undefined) => {
    if (ent === undefined) {
      bad = true;
      return '';
    }
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[ent];
    if (named) return named;
    const m = /^#(?:x([0-9a-fA-F]{1,6})|([0-9]{1,7}))$/.exec(ent);
    const code = m ? parseInt(m[1] ?? m[2]!, m[1] ? 16 : 10) : NaN;
    const ok =
      code === 0x9 ||
      code === 0xa ||
      code === 0xd ||
      (code >= 0x20 &&
        code <= 0x10ffff &&
        !(code >= 0xd800 && code <= 0xdfff) &&
        code !== 0xfffe &&
        code !== 0xffff);
    if (!ok) bad = true;
    return ok ? String.fromCodePoint(code) : '';
  });
  return bad ? null : out;
}

/** Fim da tag (o `>` fora de aspas) a partir de `start`; -1 se não houver ou se passar do limite. */
function tagEnd(text: string, start: number): number {
  let quote = '';
  const limit = Math.min(text.length, start + MAX_TAG_CHARS);
  for (let i = start; i < limit; i++) {
    const ch = text[i]!;
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '>') return i;
  }
  return -1;
}

function parseTag(body: string): { name: string; attrs: Map<string, string> } | null {
  const space = body.search(/\s/);
  const name = space < 0 ? body : body.slice(0, space);
  if (!NAME.test(name)) return null;
  const attrs = new Map<string, string>();
  const re = /\s*([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  let pos = name.length;
  const tail = /\s*$/y;
  while (pos < body.length) {
    tail.lastIndex = pos;
    if (tail.test(body)) break;
    re.lastIndex = pos;
    const m = re.exec(body);
    if (!m) return null;
    const raw = m[2] ?? m[3] ?? '';
    if (raw.length > MAX_ATTR_CHARS || attrs.has(m[1]!)) return null;
    const value = decodeEntities(raw);
    if (value === null) return null;
    attrs.set(m[1]!, value);
    pos = re.lastIndex;
  }
  return { name, attrs };
}

function checkProlog(text: string): boolean {
  if (text.startsWith('\uFEFF\uFEFF') || text.includes('\u0000')) return false;
  const decl = /^\uFEFF?<\?xml\s[^?]*?encoding\s*=\s*["']([^"']+)["']/.exec(text);
  return !decl || decl[1]!.toLowerCase() === 'utf-8';
}

/** Percorre o XML chamando o `handler`. Recusa DOCTYPE, ENTITY, CDATA e o que passar dos limites. */
export function scanXml(text: string, handler: XmlHandler): ReadResult<null> {
  if (FORBIDDEN.test(text) || !checkProlog(text)) return fail(BAD_XML);
  let pos = 0;
  let depth = 0;
  while (pos < text.length) {
    const lt = text.indexOf('<', pos);
    const chunk = text.slice(pos, lt < 0 ? text.length : lt);
    if (chunk.trim() !== '') {
      const decoded = chunk.length <= MAX_TEXT_CHARS ? decodeEntities(chunk) : null;
      if (decoded === null || depth === 0) return fail(BAD_XML);
      handler.text(decoded);
    }
    if (lt < 0) break;
    const step = scanMarkup(text, lt, handler, depth);
    if (step === null) return fail(BAD_XML);
    [pos, depth] = step;
  }
  return depth === 0 ? { ok: true, value: null } : fail(BAD_XML);
}

/** Uma marcação a partir de `lt`; devolve a nova posição e a profundidade, ou null se inválida. */
function scanMarkup(
  text: string,
  lt: number,
  handler: XmlHandler,
  depth: number,
): [number, number] | null {
  if (text.startsWith('<?', lt)) {
    const end = text.indexOf('?>', lt);
    return end < 0 ? null : [end + 2, depth];
  }
  if (text.startsWith('<!--', lt)) {
    const end = text.indexOf('-->', lt);
    return end < 0 ? null : [end + 3, depth];
  }
  const end = tagEnd(text, lt + 1);
  if (end < 0) return null;
  const inner = text.slice(lt + 1, end);
  if (inner.startsWith('/')) {
    const name = inner.slice(1).trim();
    if (!NAME.test(name) || depth === 0) return null;
    handler.close(name);
    return [end + 1, depth - 1];
  }
  const selfClosing = inner.endsWith('/');
  const tag = parseTag(selfClosing ? inner.slice(0, -1).trimEnd() : inner);
  if (!tag) return null;
  const next = selfClosing ? depth : depth + 1;
  if (next > MAX_DEPTH) return null;
  handler.open(tag.name, tag.attrs, selfClosing);
  if (selfClosing) handler.close(tag.name);
  return [end + 1, next];
}
