/**
 * Leitura do ZIP do XLSX (ADR 0004). O diretório central é lido aqui, com as recusas do ADR; a
 * descompressão usa só a classe de fluxo `Inflate` do fflate (síncrona, sem Worker), em pedaços de
 * 4 KB, contando os bytes de saída e abortando ao passar dos tetos. O tamanho declarado não é confiado.
 */
import { Inflate, strFromU8 } from 'fflate';
import type { ReadResult } from '@fassad/core';
import { fail } from './limits';

export const MAX_ENTRIES = 64;
export const MAX_ENTRY_BYTES = 32 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 64 * 1024 * 1024;
/** Razão máxima saída/entrada por entrada (acima do máximo possível do deflate, ~1.032:1). */
export const MAX_RATIO = 1_100;
const CHUNK = 4 * 1024;

const BAD_ZIP = 'O arquivo não é um XLSX válido.';
const TOO_LARGE = 'O XLSX descompactado passa do limite.';

interface Entry {
  name: string;
  method: number;
  compressed: number;
  size: number;
  offset: number;
}

const u16 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const u32 = (b: Uint8Array, i: number) => (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0;

function findEnd(bytes: Uint8Array): number {
  const min = Math.max(0, bytes.length - 22 - 0xffff);
  for (let i = bytes.length - 22; i >= min; i--) {
    if (u32(bytes, i) === 0x06054b50) return i;
  }
  return -1;
}

function readDirectory(bytes: Uint8Array): ReadResult<Map<string, Entry>> {
  const end = findEnd(bytes);
  if (end < 0) return fail(BAD_ZIP);
  const count = u16(bytes, end + 10);
  const dirSize = u32(bytes, end + 12);
  let p = u32(bytes, end + 16);
  if (u16(bytes, end + 4) !== 0 || u16(bytes, end + 6) !== 0 || u16(bytes, end + 8) !== count) {
    return fail(BAD_ZIP);
  }
  if (count === 0xffff || dirSize === 0xffffffff || p === 0xffffffff) return fail(BAD_ZIP);
  if (count > MAX_ENTRIES) return fail('O XLSX tem arquivos internos demais.');
  if (p + dirSize > end) return fail(BAD_ZIP);
  const entries = new Map<string, Entry>();
  for (let n = 0; n < count; n++) {
    if (p + 46 > end || u32(bytes, p) !== 0x02014b50) return fail(BAD_ZIP);
    const flags = u16(bytes, p + 8);
    const method = u16(bytes, p + 10);
    const compressed = u32(bytes, p + 20);
    const size = u32(bytes, p + 24);
    const nameLen = u16(bytes, p + 28);
    const next = p + 46 + nameLen + u16(bytes, p + 30) + u16(bytes, p + 32);
    if (next > end) return fail(BAD_ZIP);
    const name = strFromU8(bytes.subarray(p + 46, p + 46 + nameLen));
    const zip64 = compressed === 0xffffffff || size === 0xffffffff;
    if (flags & 1 || (method !== 0 && method !== 8) || zip64 || entries.has(name)) {
      return fail(BAD_ZIP);
    }
    entries.set(name, { name, method, compressed, size, offset: u32(bytes, p + 42) });
    p = next;
  }
  return { ok: true, value: entries };
}

/** ZIP aberto: lista de nomes e leitura de uma entrada pelo nome exato, com teto total. */
export interface Zip {
  has: (name: string) => boolean;
  read: (name: string) => ReadResult<Uint8Array>;
}

export function openZip(bytes: Uint8Array): ReadResult<Zip> {
  const dir = readDirectory(bytes);
  if (!dir.ok) return dir;
  let total = 0;
  return {
    ok: true,
    value: {
      has: (name) => dir.value.has(name),
      read: (name) => {
        const entry = dir.value.get(name);
        if (!entry) return fail(BAD_ZIP);
        const out = readEntry(bytes, entry, MAX_TOTAL_BYTES - total);
        if (out.ok) total += out.value.length;
        return out;
      },
    },
  };
}

function readEntry(bytes: Uint8Array, e: Entry, budget: number): ReadResult<Uint8Array> {
  const p = e.offset;
  if (p + 30 > bytes.length || u32(bytes, p) !== 0x04034b50) return fail(BAD_ZIP);
  const nameLen = u16(bytes, p + 26);
  const start = p + 30 + nameLen + u16(bytes, p + 28);
  const local = strFromU8(bytes.subarray(p + 30, p + 30 + nameLen));
  if (local !== e.name || u16(bytes, p + 6) & 1 || start + e.compressed > bytes.length) {
    return fail(BAD_ZIP);
  }
  const data = bytes.subarray(start, start + e.compressed);
  const limit = Math.min(MAX_ENTRY_BYTES, budget, MAX_RATIO * Math.max(e.compressed, 1));
  if (e.size > limit) return fail(TOO_LARGE);
  // Para no tamanho declarado: saída maior que a declarada já é arquivo adulterado.
  const out = e.method === 0 ? data.slice() : inflate(data, e.size);
  if (out === 'grande') return fail(TOO_LARGE);
  if (out === 'invalido' || out.length !== e.size) return fail(BAD_ZIP);
  return { ok: true, value: out };
}

class LimitExceeded extends Error {}

/** Descomprime em pedaços pequenos; aborta quando a saída passa de `limit`. */
function inflate(data: Uint8Array, limit: number): Uint8Array | 'grande' | 'invalido' {
  const parts: Uint8Array[] = [];
  let size = 0;
  const stream = new Inflate((chunk) => {
    size += chunk.length;
    if (size > limit) throw new LimitExceeded();
    parts.push(chunk);
  });
  try {
    for (let i = 0; i < data.length; i += CHUNK) {
      stream.push(data.subarray(i, i + CHUNK), i + CHUNK >= data.length);
    }
    if (data.length === 0) stream.push(new Uint8Array(0), true);
  } catch (err) {
    return err instanceof LimitExceeded ? 'grande' : 'invalido';
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
