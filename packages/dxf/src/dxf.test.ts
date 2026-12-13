import { strFromU8, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  applyLayout,
  DXF_LAYERS,
  facadeDrawing,
  guessElement,
  initialAssignment,
  layerMapOf,
  layoutImpact,
  mergeLayerMap,
  profileSchema,
  exampleProfile,
  interpretDrawing,
  polygonAreaMm2,
  syntheticProject,
  type LayerMap,
} from '@fassad/core';
import { readDxf } from './read';
import { writeDxf } from './write';
import { sampleDxf, SAMPLE_LAYERS, SAMPLE_OFFSET } from './samples';
import { MAX_DXF_BYTES, MAX_ENTITIES, MAX_LAYERS, MAX_VERTICES } from './limits';

const bytes = (text: string) => strToU8(text);
const read = (text: string) => readDxf(bytes(text));
const pairs = (...p: Array<[number, string | number]>) =>
  p.map(([c, v]) => `${c}\n${v}`).join('\n');
const doc = (entities: string, header = '') =>
  `${header}0\nSECTION\n2\nENTITIES\n${entities.trimEnd()}\n0\nENDSEC\n0\nEOF\n`;
const line = (layer: string, x1: number, y1: number, x2: number, y2: number) =>
  pairs([0, 'LINE'], [8, layer], [10, x1], [20, y1], [11, x2], [21, y2]);

const MAP: LayerMap = {
  contorno: [SAMPLE_LAYERS.contorno],
  pavimentos: [SAMPLE_LAYERS.pavimentos],
  vaos: [SAMPLE_LAYERS.vaos],
  juntas: [SAMPLE_LAYERS.juntas],
  tela: [SAMPLE_LAYERS.tela],
};
const sample = () => {
  const r = read(sampleDxf());
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const facade = () =>
  syntheticProject({ id: 'x', now: new Date('2026-11-22T12:00:00Z') }).fachadas[0]!;

describe('DXF sintético', () => {
  it('o arquivo de exemplo em samples/ é exatamente a saída do gerador', async () => {
    await expect(sampleDxf()).toMatchFileSnapshot('../../../samples/fachada-sintetica.dxf');
  });

  it('é lido com as camadas e a unidade declaradas; arco e círculo viram formas, só o texto é contado', () => {
    const d = sample();
    expect(d.suggestedUnit).toBe('mm');
    expect(new Set(d.shapes.map((s) => s.layer))).toEqual(
      new Set(Object.values(SAMPLE_LAYERS)),
    );
    expect(d.ignoredEntities).toBe(1);
    expect(d.approximatedArcs).toBe(2);
    expect(JSON.stringify(d)).not.toContain('Anotação');
  });

  it('interpreta a elevação igual à fachada que o gerou (origem no canto do contorno)', () => {
    const f = facade();
    const r = interpretDrawing(sample(), MAP, { unit: 'mm', originX: null, originY: null });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.larguraMm).toBe(f.larguraMm);
    expect(r.pavimentos).toEqual(
      f.pavimentos.map((p) => ({ cotaMm: p.cotaMm, alturaMm: p.alturaMm })),
    );
    expect(r.vaos).toHaveLength(f.vaos.length);
    const area = (list: Array<{ poligono: Array<{ xMm: number; yMm: number }> }>) =>
      list.reduce((a, v) => a + polygonAreaMm2(v.poligono), 0);
    expect(area(r.vaos)).toBeCloseTo(area(f.vaos), 3);
    expect(r.juntasMm).toEqual(f.juntasVerticaisMm);
    expect(r.zonasTela).toHaveLength(1);
    expect(r.report.recusadas).toBe(0);
  });

  it('origem informada pelo usuário na unidade do desenho', () => {
    const f = facade();
    const r = interpretDrawing(sample(), MAP, {
      unit: 'mm',
      originX: SAMPLE_OFFSET.x,
      originY: SAMPLE_OFFSET.y,
    });
    expect(r.ok && r.larguraMm).toBe(f.larguraMm);
    // origem acima da base: o contorno perde a faixa de baixo
    const up = interpretDrawing(sample(), MAP, {
      unit: 'mm',
      originX: SAMPLE_OFFSET.x,
      originY: SAMPLE_OFFSET.y + 3000,
    });
    expect(up.ok && up.alturaMm).toBe(
      facade().pavimentos.reduce((m, p) => Math.max(m, p.cotaMm + p.alturaMm), 0) - 3000,
    );
  });

  it('unidade em cm e m multiplica as medidas; contorno sem camada mapeada é recusado', () => {
    const asCm = interpretDrawing(sample(), MAP, { unit: 'm', originX: null, originY: null });
    expect(asCm.ok).toBe(false); // em metros o contorno passa do teto de 1.000 m
    const none = interpretDrawing(
      sample(),
      { ...MAP, contorno: [] },
      { unit: 'mm', originX: null, originY: null },
    );
    expect(none).toEqual({
      ok: false,
      error: 'Mapeie ao menos uma camada ao contorno da fachada.',
    });
  });

  it('sem linhas de piso: um pavimento só, com aviso', () => {
    const r = interpretDrawing(
      sample(),
      { ...MAP, pavimentos: [] },
      { unit: 'mm', originX: null, originY: null },
    );
    expect(r.ok && r.pavimentos).toHaveLength(1);
    expect(r.ok && r.warnings.join(' ')).toContain('único pavimento');
  });
});

describe('sugestão de elemento pelo nome da camada', () => {
  it('reconhece nomes comuns, com ou sem acento, e deixa o resto para o usuário', () => {
    const g = (n: string) => guessElement(n);
    expect(Object.values(SAMPLE_LAYERS).map(g)).toEqual([
      'contorno',
      'pavimentos',
      'vaos',
      'juntas',
      'tela',
      null,
    ]);
    expect(g('A-VÃO-01')).toBe('vaos');
    expect(g('Níveis')).toBe('pavimentos');
    expect(g('0')).toBeNull();
    // Desenhos de arquitetura sem camada de contorno: as paredes dão o quadro da fachada.
    expect(g('A-PARED')).toBe('contorno');
    expect(g('A-PAREDES')).toBe('contorno');
    expect(g('A-JANELA')).toBe('vaos');
  });
});

describe('DXF: leitura', () => {
  it('LINE, LWPOLYLINE e POLYLINE/VERTEX', () => {
    const text = doc(
      [
        line('A', 0, 0, 10, 0),
        pairs(
          [0, 'LWPOLYLINE'],
          [8, 'B'],
          [90, 3],
          [70, 1],
          [10, 0],
          [20, 0],
          [10, 5],
          [20, 0],
          [10, 5],
          [20, 5],
        ),
        pairs(
          [0, 'POLYLINE'],
          [8, 'C'],
          [70, 1],
          [10, 0],
          [20, 0],
          [30, 0],
          [0, 'VERTEX'],
          [10, 1],
          [20, 1],
          [0, 'VERTEX'],
          [10, 2],
          [20, 1],
          [0, 'VERTEX'],
          [10, 2],
          [20, 2],
          [0, 'SEQEND'],
        ),
      ].join('\n'),
    );
    const r = read(text);
    expect(r.ok && r.value.shapes.map((s) => [s.layer, s.closed, s.points.length])).toEqual([
      ['A', false, 2],
      ['B', true, 3],
      ['C', true, 3],
    ]);
  });

  it('unidade pelo $INSUNITS: 4 mm, 5 cm, 6 m; outras, nenhuma', () => {
    const header = (u: number) =>
      pairs([0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, u], [0, 'ENDSEC']) + '\n';
    const unit = (u: number) => {
      const r = read(doc(line('A', 0, 0, 1, 0), header(u)));
      return r.ok ? r.value.suggestedUnit : 'erro';
    };
    expect([unit(4), unit(5), unit(6), unit(1), unit(0)]).toEqual(['mm', 'cm', 'm', null, null]);
  });

  it('arco em polilinha é aproximado e contado; polilinha 3D e vértice de spline não entram', () => {
    const r = read(
      doc(
        [
          pairs(
            [0, 'LWPOLYLINE'],
            [8, 'A'],
            [70, 0],
            [10, 0],
            [20, 0],
            [42, 0.5],
            [10, 4],
            [20, 0],
          ),
          pairs(
            [0, 'POLYLINE'],
            [8, 'B'],
            [70, 8],
            [0, 'VERTEX'],
            [10, 0],
            [20, 0],
            [0, 'VERTEX'],
            [10, 1],
            [20, 1],
            [0, 'SEQEND'],
          ),
        ].join('\n'),
      ),
    );
    expect(r.ok && r.value.approximatedArcs).toBe(1);
    expect(r.ok && r.value.shapes).toHaveLength(1);
    expect(r.ok && r.value.ignoredEntities).toBe(1);
  });

  it('nome de camada: sem controle nem marcas de direção, com tamanho limitado, e vira texto', () => {
    const name = `<img src=x onerror=alert(1)>\u202E${'x'.repeat(100)}\u0007`;
    const r = read(doc(line(name, 0, 0, 1, 0)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const layer = r.value.shapes[0]!.layer;
    expect(layer.length).toBeLessThanOrEqual(64);
    expect(/[\p{Cc}\u202E]/u.test(layer)).toBe(false);
  });
});

describe('DXF: arquivo hostil', () => {
  const refused = (text: string | Uint8Array) => {
    const r = readDxf(typeof text === 'string' ? bytes(text) : text);
    expect(r.ok).toBe(false);
    return r.ok ? '' : r.error;
  };

  it('DWG e DXF binário são recusados com orientação', () => {
    expect(refused('AC1032\0\0\0')).toContain('DWG não é lido');
    expect(refused('AutoCAD Binary DXF\r\n\x1a\0')).toContain('DXF em texto');
    expect(refused(new Uint8Array([48, 10, 0, 0, 0]))).toContain('DXF em texto');
  });

  it('estrutura mal formada: código que não é número, par incompleto, sem seção de entidades', () => {
    expect(refused('abc\nSECTION\n')).toContain('mal formado');
    expect(refused('0\nSECTION\n2')).toContain('mal formado');
    expect(refused('0\nEOF\n')).toContain('mal formado');
    expect(refused('')).toContain('mal formado');
  });

  it('coordenada inválida, infinita ou fora de faixa recusa o arquivo, sem repetir o valor', () => {
    for (const bad of ['abc', 'NaN', 'Infinity', '1e12', '']) {
      const e = refused(doc(pairs([0, 'LINE'], [8, 'A'], [10, bad], [20, 0], [11, 1], [21, 1])));
      expect(e).toContain('coordenada inválida');
      if (bad) expect(e).not.toContain(bad);
    }
  });

  it('entidades demais', () => {
    const one = `${line('A', 0, 0, 1, 1)}\n`;
    expect(refused(doc(one.repeat(MAX_ENTITIES + 1)))).toContain('passa dos limites');
    expect(read(doc(one.repeat(1000))).ok).toBe(true);
  });

  it('camadas demais', () => {
    const many = Array.from({ length: MAX_LAYERS + 1 }, (_, i) => line(`L${i}`, 0, 0, 1, 1)).join(
      '\n',
    );
    expect(refused(doc(many))).toContain('passa dos limites');
  });

  it('vértices demais numa só polilinha', () => {
    const verts = '10\n1\n20\n2\n'.repeat(MAX_VERTICES + 1);
    expect(refused(doc(`0\nLWPOLYLINE\n8\nA\n70\n0\n${verts}`))).toContain('passa dos limites');
  });

  it('entidades do espaço papel (código 67) não entram na fachada', () => {
    const model = '0\nLINE\n8\nCONTORNO\n10\n0\n20\n0\n11\n8000\n21\n0\n';
    const paper = '0\nLINE\n8\nCONTORNO\n67\n1\n10\n-500000\n20\n0\n11\n8000\n21\n0\n';
    const poly =
      '0\nPOLYLINE\n8\nCONTORNO\n67\n1\n70\n0\n0\nVERTEX\n10\n0\n20\n0\n0\nVERTEX\n10\n9\n20\n9\n0\nSEQEND\n';
    const r = readDxf(bytes(doc(model + paper + poly)));
    if (!r.ok) throw new Error(r.error);
    expect(r.value.shapes).toHaveLength(1);
    expect(r.value.ignoredEntities).toBe(2);
  });

  it('arquivo acima do limite de tamanho', () => {
    const big = { length: MAX_DXF_BYTES + 1 } as unknown as Uint8Array;
    expect(refused(big)).toContain('MB');
  });

  it('POLYLINE sem SEQEND e VERTEX solto não derrubam a leitura', () => {
    const r = read(
      doc(
        pairs(
          [0, 'POLYLINE'],
          [8, 'A'],
          [70, 0],
          [0, 'VERTEX'],
          [10, 0],
          [20, 0],
          [0, 'VERTEX'],
          [10, 1],
          [20, 1],
        ),
      ),
    );
    expect(r.ok && r.value.shapes).toHaveLength(1);
    const lone = read(doc(pairs([0, 'VERTEX'], [10, 0], [20, 0])));
    expect(lone.ok && lone.value.ignoredEntities).toBe(1);
  });
});

describe('mapeamento de camadas e aplicação', () => {
  it('camada salva vence a sugestão; sem pista fica ignorada; __proto__ é uma camada como outra', () => {
    const layers = [
      { name: 'PAVIMENTOS', shapes: 1 },
      { name: 'XYZ', shapes: 1 },
      { name: '__proto__', shapes: 1 },
    ];
    const saved = { ...MAP, contorno: ['PAVIMENTOS'], pavimentos: [] };
    const a = initialAssignment(layers, saved);
    expect(a.get('PAVIMENTOS')).toBe('contorno');
    expect(a.get('XYZ')).toBe('');
    expect(a.get('__proto__')).toBe('');
    a.set('__proto__', 'vaos');
    expect(layerMapOf(a).vaos).toEqual(['__proto__']);
  });

  it('mescla: camadas de outro arquivo ficam, as deste arquivo valem pela escolha', () => {
    const saved = { ...MAP, vaos: ['OUTRA', 'ESQUADRIAS'] };
    const chosen = { ...MAP, vaos: [] as string[], juntas: ['ESQUADRIAS'] };
    const m = mergeLayerMap(saved, chosen, new Set(['ESQUADRIAS']));
    expect(m.vaos).toEqual(['OUTRA']);
    expect(m.juntas).toEqual([...saved.juntas.filter((n) => n !== 'ESQUADRIAS'), 'ESQUADRIAS']);
  });

  it('o perfil aceita o mapeamento e recusa mais de 20 camadas por elemento', () => {
    const p = exampleProfile();
    const many = Array.from({ length: 21 }, (_, i) => `L${i}`);
    expect(profileSchema.safeParse({ ...p, dxf: { camadas: { ...MAP } } }).success).toBe(true);
    expect(
      profileSchema.safeParse({ ...p, dxf: { camadas: { ...MAP, vaos: many } } }).success,
    ).toBe(false);
  });

  it('o impacto conta vãos, zonas e juntas que o desenho substitui', () => {
    const f = facade();
    const r = interpretDrawing(
      sample(),
      { ...MAP, vaos: [] },
      { unit: 'mm', originX: null, originY: null },
    );
    if (!r.ok) throw new Error(r.error);
    const impact = layoutImpact(f, r);
    expect(impact.vaosSubstituidos).toBe(f.vaos.length);
    expect(impact.juntasSubstituidas).toBe(f.juntasVerticaisMm.length);
    let n = 0;
    const next = applyLayout(f, r, () => `n${++n}`);
    expect(next.vaos).toHaveLength(0);
    expect(next.pavimentos.map((x) => x.id)).toEqual(f.pavimentos.map((x) => x.id));
    expect(next.pontos).toHaveLength(f.pontos.length);
  });
});

describe('escritor de DXF (Fase 8)', () => {
  const f = syntheticProject({ id: 'p', now: new Date('2026-11-22T12:00:00Z') }).fachadas[0]!;
  const withAreas = {
    ...f,
    areas: [
      {
        id: 'a1',
        nome: '=cmd|x',
        tipo: 'corte' as const,
        origem: 'manual' as const,
        travado: false,
        poligono: [
          { xMm: 100, yMm: 100 },
          { xMm: 900, yMm: 100 },
          { xMm: 900, yMm: 700 },
        ],
      },
    ],
  };

  it('o que escreve o leitor lê de volta: camadas, contagem e coordenadas', () => {
    const paths = facadeDrawing(withAreas);
    const r = readDxf(writeDxf(paths));
    if (!r.ok) throw new Error(r.error);
    const layers = new Set(r.value.shapes.map((s) => s.layer));
    expect(layers.has(DXF_LAYERS.arames)).toBe(true);
    expect(layers.has(DXF_LAYERS.corte)).toBe(true);
    expect(r.value.shapes.length).toBe(paths.length);
    const wires = r.value.shapes.filter((s) => s.layer === DXF_LAYERS.arames);
    expect(wires.length).toBe(f.arames.length);
  });

  it('nenhum texto do projeto vai para o arquivo; camada desconhecida é descartada', () => {
    const text = strFromU8(
      writeDxf([
        ...facadeDrawing(withAreas),
        {
          layer: 'MEU-NOME',
          closed: false,
          points: [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ],
        },
      ]),
    );
    expect(text).not.toContain('=cmd');
    expect(text).not.toContain(f.nome);
    expect(text).not.toContain('MEU-NOME');
    expect(text.startsWith('0\nSECTION')).toBe(true);
  });

  it('chaves de protótipo não viram camada', () => {
    const text = strFromU8(
      writeDxf([
        {
          layer: 'constructor',
          closed: false,
          points: [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ],
        },
      ]),
    );
    expect(text).not.toContain('constructor');
  });

  it('é determinístico e recusa coordenada não finita sem quebrar', () => {
    const a = writeDxf(facadeDrawing(f));
    expect(strFromU8(a)).toBe(strFromU8(writeDxf(facadeDrawing(f))));
    expect(() =>
      writeDxf([
        {
          layer: DXF_LAYERS.arames,
          closed: false,
          points: [
            { x: NaN, y: 0 },
            { x: Infinity, y: 1 },
          ],
        },
      ]),
    ).not.toThrow();
  });
});

describe('ARC, CIRCLE e blocos (ADR 0027)', () => {
  type P = Array<[number, string | number]>;
  const ok = (text: string) => {
    const r = read(text);
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };
  const err = (text: string) => {
    const r = read(text);
    return r.ok ? '' : r.error;
  };
  const arc = (a0: number, a1: number, extra: P = [], r = 100) =>
    pairs([0, 'ARC'], [8, 'A'], [10, 0], [20, 0], [40, r], [50, a0], [51, a1], ...extra);
  const block = (name: string, bx: number, by: number, inner: string) =>
    `${pairs([0, 'BLOCK'], [8, '0'], [2, name], [70, 0], [10, bx], [20, by])}\n${inner}\n${pairs([0, 'ENDBLK'], [8, '0'])}`;
  const insert = (name: string, layer: string, x: number, y: number, extra: P = []) =>
    pairs([0, 'INSERT'], [8, layer], [2, name], [10, x], [20, y], ...extra);
  const docB = (blocks: string, entities: string) =>
    `0\nSECTION\n2\nBLOCKS\n${blocks}\n0\nENDSEC\n${doc(entities)}`;
  const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

  it('ARC vira polilinha de segmentos de 1°, do ângulo inicial ao final', () => {
    const d = ok(doc(arc(0, 90)));
    const s = d.shapes[0]!;
    expect(s.closed).toBe(false);
    expect(s.points).toHaveLength(91);
    near(s.points[0]!.x, 100);
    near(s.points[0]!.y, 0);
    near(s.points[90]!.x, 0);
    near(s.points[90]!.y, 100);
    expect(d.approximatedArcs).toBe(1);
    expect(d.ignoredEntities).toBe(0);
  });

  it('ARC que cruza 0° e arco curto mantêm o mínimo de dois segmentos', () => {
    expect(ok(doc(arc(350, 10))).shapes[0]!.points).toHaveLength(21);
    const tiny = ok(doc(arc(0, 1))).shapes[0]!.points;
    expect(tiny).toHaveLength(3);
    expect(ok(doc(arc(0, 1))).shapes[0]!.points).toHaveLength(3);
  });

  it('ARC sem abertura, sem raio positivo ou espelhado é ignorado e contado', () => {
    expect(ok(doc(arc(90, 90))).ignoredEntities).toBe(1);
    expect(ok(doc(arc(0, 90, [], 0))).ignoredEntities).toBe(1);
    expect(ok(doc(arc(0, 90, [], -5))).ignoredEntities).toBe(1);
    expect(ok(doc(arc(0, 90, [[230, -1]]))).ignoredEntities).toBe(1);
    expect(ok(doc(arc(0, 90, [[230, 1]]))).shapes).toHaveLength(1);
    expect(ok(doc(pairs([0, 'ARC'], [8, 'A'], [10, 0], [20, 0], [40, 5]))).ignoredEntities).toBe(1);
  });

  it('CIRCLE vira polígono fechado de 360 lados; raio inválido recusa o arquivo', () => {
    const c = ok(doc(pairs([0, 'CIRCLE'], [8, 'A'], [10, 5], [20, 6], [40, 10])));
    expect(c.shapes[0]!.closed).toBe(true);
    expect(c.shapes[0]!.points).toHaveLength(360);
    near(c.shapes[0]!.points[0]!.x, 15);
    near(c.shapes[0]!.points[0]!.y, 6);
    expect(err(doc(pairs([0, 'CIRCLE'], [8, 'A'], [10, 0], [20, 0], [40, 'x'])))).toContain(
      'coordenada inválida',
    );
  });

  it('ARC fora da faixa de coordenadas é recusado', () => {
    const far = pairs([0, 'CIRCLE'], [8, 'A'], [10, 1e9], [20, 0], [40, 1e9]);
    expect(err(doc(far))).toContain('coordenada inválida');
  });

  it('INSERT aplica ponto-base, escala, rotação e inserção; camada 0 herda a do INSERT', () => {
    const inner = `${line('0', 10, 10, 20, 10)}\n${line('PROPRIA', 10, 10, 20, 10)}`;
    const d = ok(
      docB(block('B', 10, 10, inner), insert('B', 'L', 100, 200, [[41, 2], [42, 2], [50, 90]])),
    );
    expect(d.shapes.map((s) => s.layer)).toEqual(['L', 'PROPRIA']);
    const s = d.shapes[0]!;
    near(s.points[0]!.x, 100);
    near(s.points[0]!.y, 200);
    near(s.points[1]!.x, 100);
    near(s.points[1]!.y, 220);
    expect(d.ignoredEntities).toBe(0);
  });

  it('INSERT com escalas diferentes e negativa (espelho) transforma cada eixo', () => {
    const d = ok(
      docB(block('B', 0, 0, line('0', 1, 1, 2, 3)), insert('B', 'L', 0, 0, [[41, -2], [42, 3]])),
    );
    const [a, b] = d.shapes[0]!.points;
    expect([a!.x, a!.y, b!.x, b!.y]).toEqual([-2, 3, -4, 9]);
  });

  it('o mesmo bloco inserido duas vezes gera duas cópias; bloco sem INSERT não gera nada', () => {
    const b = block('B', 0, 0, line('0', 0, 0, 1, 0));
    const two = ok(docB(b, `${insert('B', 'L', 0, 0)}\n${insert('B', 'L', 50, 0)}`));
    expect(two.shapes.map((s) => s.points[0]!.x)).toEqual([0, 50]);
    expect(ok(docB(b, line('A', 0, 0, 1, 1))).shapes).toHaveLength(1);
  });

  it('blocos aninhados compõem as transformações', () => {
    const inner = block('B', 0, 0, line('0', 0, 0, 1, 0));
    const outer = block('A', 0, 0, insert('B', '0', 5, 0));
    const d = ok(docB(`${inner}\n${outer}`, insert('A', 'L', 100, 0)));
    expect(d.shapes).toHaveLength(1);
    expect(d.shapes[0]!.layer).toBe('L');
    expect(d.shapes[0]!.points.map((p) => p.x)).toEqual([105, 106]);
  });

  it('bloco que se insere a si mesmo termina e é contado como ignorado', () => {
    const d = ok(docB(block('A', 0, 0, insert('A', '0', 0, 0)), insert('A', 'L', 0, 0)));
    expect(d.shapes).toHaveLength(0);
    expect(d.ignoredEntities).toBe(1);
  });

  it('a profundidade máxima de aninhamento é 8: 8 níveis expandem, 9 não', () => {
    const chain = (levels: number) => {
      const parts = [block('B0', 0, 0, line('0', 0, 0, 1, 0))];
      for (let k = 1; k <= levels; k++) parts.push(block(`B${k}`, 0, 0, insert(`B${k - 1}`, '0', 0, 0)));
      return parts.join('\n');
    };
    expect(ok(docB(chain(7), insert('B7', 'L', 0, 0))).shapes).toHaveLength(1);
    const deep = ok(docB(chain(8), insert('B8', 'L', 0, 0)));
    expect(deep.shapes).toHaveLength(0);
    expect(deep.ignoredEntities).toBe(1);
  });

  it('explosão de blocos (10 inserções por nível) é recusada pelo limite de entidades', () => {
    const parts = [block('B0', 0, 0, line('0', 0, 0, 1, 0))];
    const ten = (n: string) => Array.from({ length: 10 }, () => insert(n, '0', 0, 0)).join('\n');
    for (let k = 1; k <= 6; k++) parts.push(block(`B${k}`, 0, 0, ten(`B${k - 1}`)));
    expect(err(docB(parts.join('\n'), insert('B6', 'L', 0, 0)))).toContain('passa dos limites');
  });

  it('bloco ausente, anônimo, escala nula, matriz de inserções e espelho são ignorados', () => {
    const b = block('B', 0, 0, line('0', 0, 0, 1, 0));
    const anon = block('*U1', 0, 0, line('0', 0, 0, 1, 0));
    const run = (e: string) => ok(docB(`${b}\n${anon}`, e));
    expect(run(insert('NAO-EXISTE', 'L', 0, 0)).ignoredEntities).toBe(1);
    expect(run(insert('*U1', 'L', 0, 0)).ignoredEntities).toBe(1);
    expect(run(insert('B', 'L', 0, 0, [[41, 0]])).ignoredEntities).toBe(1);
    expect(run(insert('B', 'L', 0, 0, [[70, 2]])).ignoredEntities).toBe(1);
    expect(run(insert('B', 'L', 0, 0, [[230, -1]])).ignoredEntities).toBe(1);
    expect(run(insert('B', 'L', 0, 0, [[70, 1]])).shapes).toHaveLength(1);
  });

  it('escala inválida recusa o arquivo; resultado fora da faixa também', () => {
    const b = block('B', 0, 0, line('0', 1e9, 0, 0, 0));
    expect(err(docB(b, insert('B', 'L', 0, 0, [[41, 'abc']])))).toContain('coordenada inválida');
    expect(err(docB(b, insert('B', 'L', 0, 0, [[41, 1e9]])))).toContain('coordenada inválida');
    const base = pairs([0, 'BLOCK'], [8, '0'], [2, 'C'], [10, 'x'], [20, 0]);
    const badBase = `${base}\n${pairs([0, 'ENDBLK'], [8, '0'])}`;
    expect(err(docB(badBase, line('A', 0, 0, 1, 1)))).toContain('coordenada inválida');
  });

  it('entidade sem forma dentro do bloco só conta como ignorada quando o bloco é inserido', () => {
    const hatch = pairs([0, 'HATCH'], [8, '0']);
    const b = block('B', 0, 0, `${hatch}\n${line('0', 0, 0, 1, 0)}`);
    expect(ok(docB(b, line('A', 0, 0, 1, 1))).ignoredEntities).toBe(0);
    expect(ok(docB(b, `${insert('B', 'L', 0, 0)}\n${insert('B', 'L', 9, 0)}`)).ignoredEntities).toBe(2);
  });

  it('entidades de espaço papel (código 67) continuam ignoradas, inclusive ARC e INSERT', () => {
    const b = block('B', 0, 0, line('0', 0, 0, 1, 0));
    expect(ok(doc(arc(0, 90, [[67, 1]]))).ignoredEntities).toBe(1);
    expect(ok(docB(b, insert('B', 'L', 0, 0, [[67, 1]]))).shapes).toHaveLength(0);
  });

  it('o limite de entidades de bloco inclui o cabeçalho: MAX-1 linhas passam, MAX recusam', () => {
    const one = line('A', 0, 0, 1, 1);
    const wrap = (n: number) => docB(block('B', 0, 0, `${one}\n`.repeat(n).trimEnd()), one);
    expect(ok(wrap(MAX_ENTITIES - 1)).shapes).toHaveLength(1);
    expect(err(wrap(MAX_ENTITIES))).toContain('passa dos limites');
  });
});

describe('erro da aproximação de arcos', () => {
  it('a flecha máxima fica abaixo de 0,0000381·r, e os segmentos continuam limitados', () => {
    for (const r of [100, 5000]) {
      const txt = doc(pairs([0, 'ARC'], [8, 'A'], [10, 0], [20, 0], [40, r], [50, 0], [51, 359]));
      const res = read(txt);
      if (!res.ok) throw new Error(res.error);
      const pts = res.value.shapes[0]!.points;
      expect(pts.length).toBeLessThanOrEqual(361);
      const a = pts[0]!;
      const b = pts[1]!;
      const sag = r - Math.hypot((a.x + b.x) / 2, (a.y + b.y) / 2);
      expect(sag).toBeLessThan(0.0000381 * r);
    }
  });
});
