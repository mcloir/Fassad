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

  it('é lido com as camadas e a unidade declaradas; texto, arco e círculo são só contados', () => {
    const d = sample();
    expect(d.suggestedUnit).toBe('mm');
    expect(new Set(d.shapes.map((s) => s.layer))).toEqual(
      new Set(Object.values(SAMPLE_LAYERS).slice(0, 5)),
    );
    expect(d.ignoredEntities).toBe(3);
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
