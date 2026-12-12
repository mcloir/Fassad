/**
 * DXF sintético (ADR 0007), gerado por código a partir do projeto sintético do `core`: nada aqui
 * vem de projeto real. A origem do desenho fica deslocada de propósito (a "base da torre" não é
 * (0, 0)) e há entidades que o leitor ignora (texto, arco, círculo).
 */
import { syntheticProject, type Facade } from '@fassad/core';

/** Deslocamento do desenho em relação à origem (mm). */
export const SAMPLE_OFFSET = { x: 10_000, y: 5_000 };

/** Nomes de camada do DXF sintético. */
export const SAMPLE_LAYERS = {
  contorno: 'FACHADA-CONTORNO',
  pavimentos: 'PAVIMENTOS',
  vaos: 'ESQUADRIAS',
  juntas: 'JUNTAS',
  tela: 'TELA-PROJETO',
  texto: 'ANOTACOES',
} as const;

type Pair = [number, string | number];

const body = (pairs: Pair[]) => pairs.map(([c, v]) => `${c}\n${v}`).join('\n');

const at = (x: number, y: number): Pair[] => [
  [10, x + SAMPLE_OFFSET.x],
  [20, y + SAMPLE_OFFSET.y],
];

function line(layer: string, x1: number, y1: number, x2: number, y2: number): Pair[] {
  return [
    [0, 'LINE'],
    [8, layer],
    ...at(x1, y1),
    [11, x2 + SAMPLE_OFFSET.x],
    [21, y2 + SAMPLE_OFFSET.y],
  ];
}

function closedPolyline(layer: string, pts: Array<{ xMm: number; yMm: number }>): Pair[] {
  return [
    [0, 'LWPOLYLINE'],
    [8, layer],
    [90, pts.length],
    [70, 1],
    ...pts.flatMap((p) => at(p.xMm, p.yMm)),
  ];
}

/** Polilinha no formato antigo (POLYLINE, VERTEX, SEQEND). */
function oldPolyline(layer: string, pts: Array<{ xMm: number; yMm: number }>): Pair[] {
  return [
    [0, 'POLYLINE'],
    [8, layer],
    [66, 1],
    [70, 1],
    ...pts.flatMap((p): Pair[] => [[0, 'VERTEX'], [8, layer], ...at(p.xMm, p.yMm)]),
    [0, 'SEQEND'],
    [8, layer],
  ];
}

function entities(f: Facade): Pair[] {
  const L = SAMPLE_LAYERS;
  const top = f.pavimentos.reduce((m, p) => Math.max(m, p.cotaMm + p.alturaMm), 0);
  const out: Pair[] = [
    ...closedPolyline(L.contorno, [
      { xMm: 0, yMm: 0 },
      { xMm: f.larguraMm, yMm: 0 },
      { xMm: f.larguraMm, yMm: top },
      { xMm: 0, yMm: top },
    ]),
  ];
  for (const p of f.pavimentos.slice(1))
    out.push(...line(L.pavimentos, 0, p.cotaMm, f.larguraMm, p.cotaMm));
  for (const v of f.vaos) out.push(...closedPolyline(L.vaos, v.poligono));
  for (const x of f.juntasVerticaisMm) out.push(...line(L.juntas, x, 0, x, top));
  const second = f.pavimentos[1];
  if (second) {
    const x0 = Math.round(f.larguraMm / 4);
    const x1 = Math.round(f.larguraMm / 2);
    const y1 = second.cotaMm + 600;
    out.push(
      ...oldPolyline(L.tela, [
        { xMm: x0, yMm: second.cotaMm },
        { xMm: x1, yMm: second.cotaMm },
        { xMm: x1, yMm: y1 },
        { xMm: x0, yMm: y1 },
      ]),
    );
  }
  out.push([0, 'TEXT'], [8, L.texto], ...at(100, 100), [1, 'Anotação sintética']);
  out.push([0, 'ARC'], [8, L.texto], ...at(500, 500), [40, 300], [50, 0], [51, 90]);
  out.push([0, 'CIRCLE'], [8, L.texto], ...at(800, 800), [40, 100]);
  return out;
}

/** DXF ASCII da primeira fachada do projeto sintético, em mm. */
export function sampleDxf(): string {
  const f = syntheticProject({ id: 'exemplo', now: new Date('2026-11-22T12:00:00Z') }).fachadas[0]!;
  const header: Pair[] = [
    [0, 'SECTION'],
    [2, 'HEADER'],
    [9, '$ACADVER'],
    [1, 'AC1015'],
    [9, '$INSUNITS'],
    [70, 4],
    [0, 'ENDSEC'],
  ];
  const tables: Pair[] = [
    [0, 'SECTION'],
    [2, 'TABLES'],
    [0, 'TABLE'],
    [2, 'LAYER'],
    [0, 'ENDTAB'],
    [0, 'ENDSEC'],
  ];
  const ents: Pair[] = [[0, 'SECTION'], [2, 'ENTITIES'], ...entities(f), [0, 'ENDSEC']];
  return `${body([...header, ...tables, ...ents, [0, 'EOF']])}\n`;
}
