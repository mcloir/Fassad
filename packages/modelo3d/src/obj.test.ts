import { describe, expect, it } from 'vitest';
import { readObj, cleanName, type ObjOptions } from './obj';
import { isPlausibleSize, meshSize } from './size';
import {
  MAX_FACE_VERTICES,
  MAX_FACES,
  MAX_GROUPS,
  MAX_LINE_BYTES,
  MAX_LINES,
  MAX_NAME_CHARS,
  MAX_OBJ_BYTES,
  MAX_TRIANGLES,
  MAX_VERTICES,
} from './limits';

const enc = (text: string) => Uint8Array.from(text, (ch) => ch.charCodeAt(0) & 0xff);
const MM: ObjOptions = { unit: 'mm', upAxis: 'z' };
const read = (text: string, options: ObjOptions = MM) => readObj(enc(text), options);
const QUAD = 'v 0 0 0\nv 1000 0 0\nv 1000 0 3000\nv 0 0 3000\nf 1 2 3 4\n';

function ok(text: string, options: ObjOptions = MM) {
  const r = read(text, options);
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

describe('readObj', () => {
  it('lê um quadrilátero e tria em leque (2 triângulos)', () => {
    const m = ok(QUAD);
    expect(m.vertices.length).toBe(12);
    expect(Array.from(m.triangles)).toEqual([0, 1, 2, 0, 2, 3]);
    expect(Array.from(m.triangleGroup)).toEqual([-1, -1]);
  });

  it.each([
    ['mm', 1000],
    ['cm', 10_000],
    ['m', 1_000_000],
    ['in', 25_400],
  ] as const)('unidade %s converte para mm', (unit, expected) => {
    const m = ok('v 0 0 0\nv 1 0 0\nv 1 0 1\nf 1 2 3\n', { unit, upAxis: 'z' });
    expect(m.vertices[3]).toBe(expected / 1000);
    expect(meshSize(m).x).toBe(unit === 'mm' ? 1 : unit === 'cm' ? 10 : unit === 'm' ? 1000 : 25.4);
  });

  it('recusa unidade ou eixo inválido (sem valor padrão silencioso)', () => {
    for (const unit of ['', 'ft', 'constructor', '__proto__']) {
      expect(read(QUAD, { unit: unit as never, upAxis: 'z' }).ok).toBe(false);
    }
    expect(read(QUAD, { unit: 'mm', upAxis: 'x' as never }).ok).toBe(false);
  });

  it('Y para cima vira Z para cima', () => {
    const m = ok('v 1 2 3\nv 4 5 6\nv 7 8 9\nf 1 2 3\n', { unit: 'mm', upAxis: 'y' });
    expect(Array.from(m.vertices.slice(0, 3))).toEqual([1, -3, 2]);
  });

  it('índices negativos são relativos ao fim; formato v/vt/vn lê só o vértice', () => {
    const m = ok('v 0 0 0\nv 1 0 0\nv 1 0 1\nf -3/1/1 -2//2 -1\n');
    expect(Array.from(m.triangles)).toEqual([0, 1, 2]);
  });

  it('coordenada negativa e notação científica', () => {
    const m = ok('v -1.5e3 +2 .5\nv 0 0 0\nv 1 0 0\nf 1 2 3\n');
    expect(Array.from(m.vertices.slice(0, 3))).toEqual([-1500, 2, 0.5]);
  });

  it('grupos: nomes limpos, repetidos reaproveitam o índice, nome vazio sai do grupo', () => {
    const m = ok(`v 0 0 0\nv 1 0 0\nv 1 0 1\ng Parede\nf 1 2 3\ng\nf 1 2 3\no Parede\nf 1 2 3\n`);
    expect(m.groups).toEqual(['Parede']);
    expect(Array.from(m.triangleGroup)).toEqual([0, -1, 0]);
  });

  it('mtllib, usemtl, vt, vn e linhas soltas são só contados; nada é aberto', () => {
    const m = ok(`mtllib ../../x.mtl\nusemtl m\nvt 0 0\nvn 0 1 0\n${QUAD}l 1 2\n# comentário\n`);
    expect(m.ignoredLines).toBe(5);
  });

  it('CRLF e linhas em branco', () => {
    expect(ok(QUAD.replace(/\n/g, '\r\n') + '\r\n\r\n').triangles.length).toBe(6);
  });
});

describe('readObj: arquivo hostil', () => {
  const triangle = 'v 0 0 0\nv 1 0 0\nv 1 0 1\n';
  const bad = (text: string) => {
    const r = read(text);
    expect(r.ok).toBe(false);
    return r.ok ? '' : r.error;
  };

  it('binário e byte nulo', () => {
    expect(readObj(Uint8Array.from([0x76, 0, 0x20]), MM).ok).toBe(false);
    expect(readObj(Uint8Array.from([0x76, 0x01, 0x20]), MM).ok).toBe(false);
  });

  it('acima do teto de bytes (sem alocar texto)', () => {
    const big = { length: MAX_OBJ_BYTES + 1 } as unknown as Uint8Array;
    expect(readObj(big, MM).ok).toBe(false);
  });

  it('número inválido, NaN, infinito, hexadecimal', () => {
    for (const t of ['NaN', 'Infinity', '-Infinity', '0x10', '1e999', 'abc', '1,5']) {
      bad(`v ${t} 0 0\n${triangle}f 1 2 3\n`);
    }
  });

  it('coordenada acima do teto depois da escala', () => {
    bad('v 1000001 0 0\n');
    expect(read('v 1001 0 0\n', { unit: 'm', upAxis: 'z' }).ok).toBe(false);
    expect(read('v 1000000 0 0\nv 0 0 0\nv 1 0 0\nf 1 2 3\n').ok).toBe(true);
  });

  it('vértice com menos de 3 coordenadas', () => {
    bad('v 1 2\n');
  });

  it('índice zero, fora de faixa, negativo demais, texto, enorme', () => {
    for (const f of [
      'f 0 1 2',
      'f 1 2 4',
      'f -4 1 2',
      'f a b c',
      'f 1 2 99999999999999999999',
      'f 1 2',
    ]) {
      bad(`${triangle}${f}\n`);
    }
  });

  it('face só enxerga vértices já lidos', () => {
    bad('v 0 0 0\nv 1 0 0\nf 1 2 3\nv 1 0 1\n');
  });

  it('face gigante recusada antes de triangular', () => {
    const big = Array.from({ length: MAX_FACE_VERTICES + 1 }, () => '1').join(' ');
    bad(`${triangle}f ${big}\n`);
    const edge = Array.from({ length: MAX_FACE_VERTICES }, () => '1').join(' ');
    expect(read(`${triangle}f ${edge}\n`).ok).toBe(true);
  });

  it('teto de triângulos conta o leque antes de alocar', () => {
    const face = `f ${Array.from({ length: MAX_FACE_VERTICES }, () => '1').join(' ')}\n`;
    const need = Math.ceil(MAX_TRIANGLES / (MAX_FACE_VERTICES - 2)) + 1;
    expect(need).toBeLessThanOrEqual(MAX_FACES);
    bad(triangle + face.repeat(need));
  });

  it('teto de vértices e de linhas', () => {
    bad('v 0 0 0\n'.repeat(MAX_VERTICES + 1));
    bad('# x\n'.repeat(MAX_LINES + 1));
  }, 30_000);

  it('linha gigante', () => {
    bad(`# ${'a'.repeat(MAX_LINE_BYTES)}\n`);
  });

  it('teto de grupos e nome limitado', () => {
    let text = triangle;
    for (let i = 0; i <= MAX_GROUPS; i++) text += `g n${i}\n`;
    bad(text);
    const m = ok(`${triangle}g ${'x'.repeat(500)}\nf 1 2 3\n`);
    expect(m.groups[0]?.length).toBe(MAX_NAME_CHARS);
  });

  it('sem face reconhecida', () => {
    bad(triangle);
    bad('');
  });

  it('mensagens nunca repetem o conteúdo do arquivo', () => {
    const secret = 'ClienteSecretoObra';
    const hostile = [
      `g ${secret}\nv ${secret} 0 0\n`,
      `${triangle}g ${secret}\nf ${secret} 1 2\n`,
      `mtllib ${secret}.mtl\n`,
    ];
    for (const text of hostile) expect(bad(text)).not.toContain(secret);
  });

  it('nome sem direção de texto, invisíveis nem separadores', () => {
    expect(cleanName('A\u202EB\u2066C\u200BD\uFEFFE\u2028F\u2029G')).toBe('ABCDEFG');
  });

  it('nome com HTML e fórmula vira só texto limpo (sem controle)', () => {
    expect(cleanName('<img onerror=x>\u0007=HYPERLINK("a")')).toBe(
      '<img onerror=x>=HYPERLINK("a")',
    );
  });
});

describe('meshSize', () => {
  it('caixa envolvente em mm e plausibilidade', () => {
    const m = ok(QUAD);
    expect(meshSize(m)).toEqual({ x: 1000, y: 0, z: 3000 });
    expect(isPlausibleSize(meshSize(m))).toBe(true);
    expect(isPlausibleSize({ x: 999, y: 0, z: 0 })).toBe(false);
    expect(isPlausibleSize({ x: 1000, y: 0, z: 0 })).toBe(true);
    expect(isPlausibleSize({ x: 500_000, y: 0, z: 0 })).toBe(true);
    expect(isPlausibleSize({ x: 500_001, y: 0, z: 0 })).toBe(false);
  });
});
