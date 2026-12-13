import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** O `core` é TypeScript puro (CLAUDE.md): sem DOM, arquivo, rede nem módulos do Node. */
const CORE = fileURLToPath(new URL('../packages/core/src', import.meta.url));

const PLATFORM =
  /\b(document|window|navigator|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|FileReader|Blob|TextEncoder|TextDecoder|structuredClone|process|Buffer|globalThis|require)\b/;

const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

/** Origens importadas que não são relativas nem `zod`. */
export function foreignImports(code: string): string[] {
  const out: string[] = [];
  for (const m of stripComments(code).matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    const from = m[1]!;
    if (!from.startsWith('./') && !from.startsWith('../') && from !== 'zod') out.push(from);
  }
  return out;
}

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return walk(p);
    return p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : [];
  });

describe('núcleo sem plataforma (Fase 9)', () => {
  it('packages/core não usa DOM, armazenamento, rede nem globais do Node', () => {
    const bad = walk(CORE).filter((f) => PLATFORM.test(stripComments(readFileSync(f, 'utf8'))));
    expect(bad).toEqual([]);
  });

  it('packages/core só importa arquivos próprios e zod', () => {
    const bad = walk(CORE).flatMap((f) =>
      foreignImports(readFileSync(f, 'utf8')).map((from) => `${f}: ${from}`),
    );
    expect(bad).toEqual([]);
  });

  it('packages/core só depende de zod', () => {
    const pkg = JSON.parse(readFileSync(join(CORE, '..', 'package.json'), 'utf8'));
    expect(Object.keys(pkg.dependencies ?? {})).toEqual(['zod']);
  });

  it('o detector pega o que deve pegar (casos negativos)', () => {
    expect(foreignImports("import fs from 'fs';")).toEqual(['fs']);
    expect(foreignImports("import { x } from 'node:path';")).toEqual(['node:path']);
    expect(foreignImports("import { z } from 'zod'; import a from './a';")).toEqual([]);
    expect(PLATFORM.test('const e = process.env.X')).toBe(true);
    expect(PLATFORM.test('const b = new Blob([])')).toBe(true);
    expect(PLATFORM.test('// usa window só no comentário')).toBe(true);
    expect(PLATFORM.test(stripComments('// window no comentário\nconst a = 1;'))).toBe(false);
  });
});
