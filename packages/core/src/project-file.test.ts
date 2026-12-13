import { describe, expect, it } from 'vitest';
import { exampleProfile } from './profile';
import {
  checkEdit,
  exportFileName,
  jsonDepthExceeds,
  MAX_DEPTH,
  MAX_FILE_CHARS,
  readProfileFile,
  readProjectFile,
  writeProfileFile,
  writeProjectFile,
} from './project-file';
import { newProject } from './project';
import { syntheticProject } from './samples/synthetic';

const NOW = new Date('2026-11-22T15:00:00Z');
const sample = () => syntheticProject({ id: 'exemplo', now: NOW });
const envelope = (projeto: unknown, extra: object = {}) =>
  JSON.stringify({ formato: 'fassad-projeto', versao: 1, projeto, ...extra });

describe('arquivo de projeto', () => {
  it('ida e volta sem perda', () => {
    const p = sample();
    const r = readProjectFile(writeProjectFile(p));
    expect(r).toEqual({ ok: true, value: p });
  });

  it('perfil avulso: ida e volta, e não aceita arquivo de projeto no lugar', () => {
    const perfil = exampleProfile();
    expect(readProfileFile(writeProfileFile(perfil))).toEqual({ ok: true, value: perfil });
    expect(readProfileFile(writeProjectFile(sample())).ok).toBe(false);
  });

  it('recusa JSON inválido, outro formato, sem versão e versão futura', () => {
    expect(readProjectFile('{').ok).toBe(false);
    expect(readProjectFile('[]').ok).toBe(false);
    expect(readProjectFile(JSON.stringify({ formato: 'x', versao: 1, projeto: {} })).ok).toBe(
      false,
    );
    expect(readProjectFile(JSON.stringify({ formato: 'fassad-projeto', projeto: {} })).ok).toBe(
      false,
    );
    const future = readProjectFile(
      JSON.stringify({ formato: 'fassad-projeto', versao: 3, projeto: {} }),
    );
    expect(future).toEqual({ ok: false, error: expect.stringMatching(/versão mais nova/) });
  });

  it('recusa campo extra no envelope e no projeto, inclusive __proto__ e constructor', () => {
    const p = newProject({ id: 'p', nome: 'Teste', now: NOW });
    expect(readProjectFile(envelope(p, { extra: 1 })).ok).toBe(false);
    const proto = writeProjectFile(p).replace('"id"', '"__proto__": {"polluted": true}, "id"');
    expect(readProjectFile(proto).ok).toBe(false);
    const ctor = writeProjectFile(p).replace(
      '"id"',
      '"constructor": {"prototype": {"x": 1}}, "id"',
    );
    expect(readProjectFile(ctor).ok).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('a mensagem de recusa nunca repete o conteúdo do arquivo', () => {
    const p = { ...newProject({ id: 'p', nome: 'Teste', now: NOW }), segredo: 'Obra Fulano' };
    const r = readProjectFile(envelope(p));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).not.toMatch(/Fulano|segredo/);
      expect(r.error).toMatch(/campo que o formato não conhece/);
    }
  });

  it('a mensagem localiza o problema por posição (fachada, pavimento)', () => {
    const p = sample();
    p.fachadas[1]!.pavimentos[2]!.alturaMm = 0;
    const r = readProjectFile(writeProjectFile(p));
    expect(r).toEqual({ ok: false, error: expect.stringContaining('Fachada 2 › pavimento 3:') });
  });

  it('alteração feita no app: recusa diz que não gravou e por quê, sem nome de campo interno', () => {
    const p = sample();
    p.fachadas[0]!.larguraMm = 20_000;
    expect(checkEdit(p)).toEqual({
      ok: false,
      error:
        'Alteração não gravada. Fachada 1 › arame 12: O arame fica fora da largura da fachada.',
    });
  });

  it('recusa arquivo acima de 20 MB antes de ler', () => {
    expect(readProjectFile(' '.repeat(MAX_FILE_CHARS + 1))).toEqual({
      ok: false,
      error: 'O arquivo passa de 20 MB.',
    });
  });

  it('recusa aninhamento profundo sem estourar a pilha', () => {
    const deep = '['.repeat(100_000) + ']'.repeat(100_000);
    expect(readProjectFile(deep)).toEqual({
      ok: false,
      error: 'O arquivo tem estrutura aninhada demais.',
    });
  });

  it('a varredura de profundidade ignora chaves e colchetes dentro de strings', () => {
    const inString = JSON.stringify({ a: '[[[[[[[[[[\\"{{{{{{{{' });
    expect(jsonDepthExceeds(inString, 2)).toBe(false);
    expect(jsonDepthExceeds('['.repeat(MAX_DEPTH) + ']'.repeat(MAX_DEPTH), MAX_DEPTH)).toBe(false);
    expect(jsonDepthExceeds('['.repeat(MAX_DEPTH + 1), MAX_DEPTH)).toBe(true);
  });

  it('recusa mais pontos do que o limite por fachada', () => {
    const p = sample();
    const f = p.fachadas[0]!;
    const one = f.pontos[0]!;
    f.pontos = Array.from({ length: 100_001 }, () => one);
    expect(readProjectFile(writeProjectFile(p)).ok).toBe(false);
  });

  it('nome do arquivo exportado é neutro', () => {
    expect(exportFileName('projeto', NOW)).toBe('fassad-projeto-2026-11-22.fassad.json');
    expect(exportFileName('perfil', NOW)).toBe('fassad-perfil-2026-11-22.fassad.json');
  });
});
