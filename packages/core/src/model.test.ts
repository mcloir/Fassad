import { describe, expect, it } from 'vitest';
import { facadeHeightMm, polygonAreaMm2, projectSchema, type Facade, type Project } from './model';
import { newFacade, newProject } from './project';

const NOW = new Date('2026-11-22T15:00:00Z');

function facade(over: Partial<Facade> = {}): Facade {
  return {
    ...newFacade({ id: 'f1', nome: 'Norte', larguraMm: 10_000 }),
    pavimentos: [
      { id: 'p1', nome: 'Térreo', cotaMm: 0, alturaMm: 3_000 },
      { id: 'p2', nome: '1º', cotaMm: 3_000, alturaMm: 3_000 },
    ],
    arames: [{ id: 'a1', rotulo: 'N1', xMm: 0, travado: false }],
    ...over,
  };
}

const project = (f: Facade): Project => ({
  ...newProject({ id: 'p', nome: 'Teste', now: NOW }),
  fachadas: [f],
});
const valid = (f: Facade) => projectSchema.safeParse(project(f)).success;
const point = (over: Partial<Facade['pontos'][number]> = {}) => ({
  arameId: 'a1',
  pavimentoId: 'p1',
  base: 'alvenaria' as const,
  medidaMm: 180,
  data: '2026-11-10',
  observacao: '',
  ...over,
});
const square = (x: number, y: number, s: number) => [
  { xMm: x, yMm: y },
  { xMm: x + s, yMm: y },
  { xMm: x + s, yMm: y + s },
  { xMm: x, yMm: y + s },
];

describe('modelo do projeto', () => {
  it('aceita uma fachada coerente', () => {
    expect(valid(facade({ pontos: [point()] }))).toBe(true);
  });

  it('altura da fachada = topo do pavimento mais alto; 0 sem pavimentos', () => {
    expect(facadeHeightMm(facade())).toBe(6_000);
    expect(facadeHeightMm({ pavimentos: [] })).toBe(0);
  });

  it('medida 0 é válida e null é lacuna; negativa, NaN e infinita são recusadas', () => {
    expect(valid(facade({ pontos: [point({ medidaMm: 0 })] }))).toBe(true);
    expect(valid(facade({ pontos: [point({ medidaMm: null })] }))).toBe(true);
    for (const bad of [-0.5, Number.NaN, Number.POSITIVE_INFINITY, 10_000.5]) {
      expect(valid(facade({ pontos: [point({ medidaMm: bad })] }))).toBe(false);
    }
  });

  it('largura e altura de pavimento precisam ser maiores que zero', () => {
    expect(valid(facade({ larguraMm: 0 }))).toBe(false);
    expect(
      valid(facade({ pavimentos: [{ id: 'p1', nome: 'T', cotaMm: 0, alturaMm: 0 }], arames: [] })),
    ).toBe(false);
  });

  it('pavimentos encostados são aceitos; sobrepostos por 1 mm, recusados', () => {
    const two = (cota2: number) =>
      facade({
        pavimentos: [
          { id: 'p1', nome: 'T', cotaMm: 0, alturaMm: 3_000 },
          { id: 'p2', nome: '1º', cotaMm: cota2, alturaMm: 3_000 },
        ],
      });
    expect(valid(two(3_000))).toBe(true);
    expect(valid(two(2_999))).toBe(false);
  });

  it('arame na borda da largura é aceito; 1 mm além, recusado', () => {
    expect(
      valid(facade({ arames: [{ id: 'a1', rotulo: 'N1', xMm: 10_000, travado: false }] })),
    ).toBe(true);
    expect(
      valid(facade({ arames: [{ id: 'a1', rotulo: 'N1', xMm: 10_001, travado: false }] })),
    ).toBe(false);
  });

  it('ponto que aponta para arame ou pavimento inexistente é recusado', () => {
    expect(valid(facade({ pontos: [point({ arameId: 'x' })] }))).toBe(false);
    expect(valid(facade({ pontos: [point({ pavimentoId: 'x' })] }))).toBe(false);
  });

  it('dois pontos na mesma chave (arame, pavimento, base) são recusados; bases diferentes, não', () => {
    expect(valid(facade({ pontos: [point(), point()] }))).toBe(false);
    const dois = [
      { id: 'alvenaria', nome: 'Alvenaria', alturaMm: null },
      { id: 'estrutura', nome: 'Estrutura', alturaMm: null },
    ];
    expect(
      valid(facade({ pontosMedicao: dois, pontos: [point(), point({ base: 'estrutura' })] })),
    ).toBe(true);
    // base que não é ponto de medição da fachada
    expect(valid(facade({ pontos: [point({ base: 'estrutura' })] }))).toBe(false);
  });

  it('ids repetidos são recusados', () => {
    const f = facade();
    expect(valid({ ...f, arames: [...f.arames, { ...f.arames[0]! }] })).toBe(false);
    const p = project(f);
    expect(projectSchema.safeParse({ ...p, fachadas: [f, f] }).success).toBe(false);
  });

  it('vão: precisa de 3 vértices, área e ficar dentro da fachada', () => {
    const v = (poligono: { xMm: number; yMm: number }[]) =>
      valid(facade({ vaos: [{ id: 'v1', nome: 'Janela', poligono }] }));
    expect(v(square(1_000, 1_000, 1_000))).toBe(true);
    expect(v(square(9_000, 5_000, 1_000))).toBe(true); // encosta no canto superior direito
    expect(v(square(9_001, 1_000, 1_000))).toBe(false); // passa da largura
    expect(v(square(1_000, 5_001, 1_000))).toBe(false); // passa da altura
    expect(v(square(1_000, 1_000, 1_000).slice(0, 2))).toBe(false); // 2 vértices
    expect(
      v([
        { xMm: 0, yMm: 0 },
        { xMm: 1_000, yMm: 0 },
        { xMm: 2_000, yMm: 0 },
      ]),
    ).toBe(false); // sem área
  });

  it('área do polígono pela fórmula do laço, nos dois sentidos', () => {
    expect(polygonAreaMm2(square(0, 0, 1_000))).toBe(1_000_000);
    expect(polygonAreaMm2(square(0, 0, 1_000).reverse())).toBe(1_000_000);
  });

  it('data e textos: data ISO válida, observação de até 500 caracteres com quebra de linha', () => {
    expect(valid(facade({ pontos: [point({ data: '2026-02-30' })] }))).toBe(false);
    expect(valid(facade({ pontos: [point({ data: null, observacao: 'a\nb' })] }))).toBe(true);
    expect(valid(facade({ pontos: [point({ observacao: 'x'.repeat(500) })] }))).toBe(true);
    expect(valid(facade({ pontos: [point({ observacao: 'x'.repeat(501) })] }))).toBe(false);
    expect(valid(facade({ pontos: [point({ observacao: 'a\u0007b' })] }))).toBe(false);
  });

  it('rótulo do arame até 12 caracteres', () => {
    const w = (rotulo: string) =>
      valid(facade({ arames: [{ id: 'a1', rotulo, xMm: 0, travado: false }] }));
    expect(w('A'.repeat(12))).toBe(true);
    expect(w('A'.repeat(13))).toBe(false);
  });
});
