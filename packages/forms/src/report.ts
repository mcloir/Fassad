/**
 * Relatório PDF por fachada (Fase 8, ADR 0011): resumo com parâmetros e quantitativos, mapa de
 * classes com legenda e hachuras, mapa de espessura com escala e tabela de pontos. Papel branco,
 * cores fixas; a cor nunca é a única informação (hachura e legenda com valores). Nomes de projeto e
 * de fachada vão no corpo da folha, nunca no nome do arquivo. Mapas são amostrados em grade fixa:
 * o tamanho do PDF não cresce com a resolução do cálculo.
 */
import {
  columns,
  KIND,
  rows,
  type Cell,
  type FacadeQuantities,
  type MeshQuantity,
  type Surface,
} from '@fassad/core';
import { PageCanvas, textWidth, type Box, type HatchKind, type Rgb } from './canvas';
import { PAGE_H, PAGE_W } from './layout';
import { assemblePdf } from './pdf-doc';

export interface ReportFacade {
  nome: string;
  surface: Surface;
  q: FacadeQuantities;
  mesh: MeshQuantity;
  /** Taliscas pela regra de distância máxima do perfil. */
  taliscas: number;
  /** Linhas de `pointsTable` desta fachada, sem o cabeçalho. */
  pontos: readonly (readonly Cell[])[];
}

export interface ReportInput {
  projeto: string;
  cenario: string | null;
  /** Data já formatada (dd/mm/aaaa), vinda de quem chama. */
  data: string;
  parametros: readonly string[];
  fachadas: readonly ReportFacade[];
}

export type ReportResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

export const MAX_REPORT_PAGES = 300;
const POINT_PAGES_PER_FACADE = 15;
const ROWS_PER_PAGE = 52;
const M = 15;
/** Topo do mapa (mm) e altura máxima dele nas páginas de classes e de espessura. */
const MAP_TOP = 48;
const MAP_MAX_H_CLASS = 175;
const MAP_MAX_H_THICK = 170;
/** Linha do aviso quando a página não tem mapa. */
const NOTE_Y = 55;
const GRID_COLS = 120;
const GRID_ROWS = 180;

const MUTED: Rgb = [0.35, 0.35, 0.35];

interface ClassStyle {
  kind: number;
  label: string;
  color: Rgb;
  hatch: HatchKind;
}

/** Cores fixas de impressão e hachuras (as mesmas classes e rótulos das telas). */
const CLASSES: readonly ClassStyle[] = [
  { kind: KIND.cut, label: 'Corte', color: [0.84, 0.37, 0], hatch: 'diagonal' },
  { kind: KIND.single, label: 'Camada única', color: [0.34, 0.71, 0.91], hatch: 'none' },
  { kind: KIND.mesh, label: 'Camadas com tela de reforço', color: [0, 0.62, 0.45], hatch: 'cross' },
  { kind: KIND.out, label: 'Fora do admissível', color: [0.8, 0.47, 0.65], hatch: 'vertical' },
  { kind: KIND.noData, label: 'Sem dado', color: [1, 1, 1], hatch: 'dots' },
  {
    kind: KIND.opening,
    label: 'Vãos (fora da área revestível)',
    color: [0.8, 0.8, 0.8],
    hatch: 'cross',
  },
];

const RAMP: readonly Rgb[] = [
  [1, 1, 0.8],
  [0.78, 0.91, 0.71],
  [0.5, 0.8, 0.73],
  [0.25, 0.64, 0.76],
  [0.13, 0.43, 0.68],
  [0.05, 0.25, 0.5],
];

const num = (v: number, d: number) => v.toFixed(d).replace('.', ',');
const m2 = (v: number) => `${num(v, 2)} m²`;
const m3 = (v: number) => `${num(v, 3)} m³`;
const clip = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);

function cellText(c: Cell | undefined, d = 0): string {
  if (c === null || c === undefined) return '';
  return typeof c === 'number' ? num(c, d) : String(c);
}

/** Índice do intervalo [a[i], a[i+1]) que contém v, limitado às pontas. */
function slot(a: Float64Array, v: number): number {
  let lo = 0;
  let hi = a.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (a[mid]! <= v) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

interface Grid {
  cols: number;
  rows: number;
  /** Índice da célula da superfície em cada posição amostrada, linha a linha de baixo para cima. */
  cell: Int32Array;
  widthMm: number;
  heightMm: number;
}

function sampleGrid(s: Surface): Grid | null {
  const nx = columns(s);
  const ny = rows(s);
  if (nx === 0 || ny === 0) return null;
  const widthMm = s.xs[nx]!;
  const heightMm = s.ys[ny]!;
  const cols = Math.min(nx, GRID_COLS);
  const rws = Math.min(ny, GRID_ROWS);
  const cell = new Int32Array(cols * rws);
  for (let r = 0; r < rws; r++) {
    const row = slot(s.ys, ((r + 0.5) / rws) * heightMm);
    for (let c = 0; c < cols; c++) {
      cell[r * cols + c] = row * nx + slot(s.xs, ((c + 0.5) / cols) * widthMm);
    }
  }
  return { cols, rows: rws, cell, widthMm, heightMm };
}

/** Retângulos (com agrupamento horizontal) das células que o filtro aceita, em mm de página. */
function runs(
  g: Grid,
  x0: number,
  y0: number,
  w: number,
  h: number,
  pick: (cellIndex: number) => boolean,
): Box[] {
  const cw = w / g.cols;
  const ch = h / g.rows;
  const out: Box[] = [];
  for (let r = 0; r < g.rows; r++) {
    const y = y0 + (g.rows - 1 - r) * ch;
    let c = 0;
    while (c < g.cols) {
      if (!pick(g.cell[r * g.cols + c]!)) {
        c++;
        continue;
      }
      const start = c;
      while (c < g.cols && pick(g.cell[r * g.cols + c]!)) c++;
      out.push([x0 + start * cw, y, (c - start) * cw + 0.02, ch + 0.02]);
    }
  }
  return out;
}

/** Caixa do mapa dentro de (maxW × maxH), mantendo a proporção real da fachada. */
function fit(g: Grid, maxW: number, maxH: number): { w: number; h: number } {
  const k = Math.min(maxW / g.widthMm, maxH / g.heightMm);
  return { w: g.widthMm * k, h: g.heightMm * k };
}

function header(c: PageCanvas, input: ReportInput, facade: string, title: string) {
  c.text(M, 18, 14, title, { bold: true });
  c.text(M, 25, 10, `Projeto: ${clip(input.projeto, 70)}`);
  c.text(M, 31, 10, `Fachada: ${clip(facade, 70)}`);
  c.text(
    M,
    37,
    9,
    `Cenário: ${input.cenario ? clip(input.cenario, 60) : 'levantamento (sem cenário)'} · Emitido em ${input.data}`,
    { color: MUTED },
  );
  c.line(M, 41, PAGE_W - M, 41, 0.3);
}

function summaryPage(input: ReportInput, f: ReportFacade): PageCanvas {
  const c = new PageCanvas();
  header(c, input, f.nome, 'Relatório de fachada: resumo');
  let y = 50;
  c.text(M, y, 10, 'Parâmetros usados (do perfil do projeto)', { bold: true });
  for (const p of input.parametros) c.text(M + 2, (y += 5.5), 9, p);
  y += 10;
  c.text(M, y, 10, 'Quantitativos', { bold: true });
  const q = f.q;
  const lines: Array<[string, string]> = [
    ['Corte (área)', m2(q.cutM2)],
    ['Camada única', m2(q.singleM2)],
    ['Camadas com tela de reforço', m2(q.meshM2)],
    ['Fora do admissível', m2(q.outM2)],
    ['Sem dado', m2(q.noDataM2)],
    ['Vãos (fora da área revestível)', m2(q.openingM2)],
    ['Área revestível', m2(q.coatableM2)],
    ['Argamassa', m3(q.mortarM3)],
    ['Volume de corte na base', m3(q.cutVolumeM3)],
    ['Tela líquida (união das fontes)', m2(f.mesh.liquidaM2)],
    ['Tela bruta (com transpasse e perda)', m2(f.mesh.brutaM2)],
    ['Rolos de tela', f.mesh.rolos === null ? 'não calculado' : String(f.mesh.rolos)],
    ['Arames (quantidade)', String(q.wireCount)],
    ['Taliscas (estimativa, distância máxima do perfil)', String(f.taliscas)],
    ['Comprimento total de arame', `${num(q.wireLengthM, 2)} m`],
  ];
  for (const [label, value] of lines) {
    y += 6;
    c.text(M + 2, y, 9, label);
    c.text(PAGE_W - M, y, 9, value, { align: 'right' });
    c.line(M + 2, y + 1.6, PAGE_W - M, y + 1.6, 0.1, [0.8, 0.8, 0.8]);
  }
  if (f.mesh.faltando.length > 0) {
    y += 9;
    c.text(
      M,
      y,
      8.5,
      `Tela incompleta: faltam no perfil: ${clip(f.mesh.faltando.join('; '), 110)}`,
      { color: MUTED },
    );
  }
  return c;
}

function classPage(input: ReportInput, f: ReportFacade): PageCanvas {
  const c = new PageCanvas();
  header(c, input, f.nome, 'Mapa de classes de espessura');
  const g = sampleGrid(f.surface);
  if (!g) {
    c.text(M, NOTE_Y, 10, 'Sem superfície calculada (faltam arames ou pavimentos).');
    return c;
  }
  const { w, h } = fit(g, PAGE_W - 2 * M, MAP_MAX_H_CLASS);
  const x0 = (PAGE_W - w) / 2;
  const y0 = MAP_TOP;
  const kindOf = (i: number) => f.surface.kind[i]!;
  for (const cl of CLASSES) {
    const list = runs(g, x0, y0, w, h, (i) => kindOf(i) === cl.kind);
    c.fillRects(list, cl.color);
    c.hatch(list, [x0, y0, w, h], cl.hatch);
  }
  c.stroke(x0, y0, w, h, 0.3);
  legend(c, CLASSES, y0 + h + 8);
  c.text(
    M,
    PAGE_H - 22,
    8,
    `Mapa amostrado em até ${GRID_COLS} × ${GRID_ROWS} células; os números exatos estão no resumo.`,
    { color: MUTED },
  );
  return c;
}

function legend(c: PageCanvas, items: readonly ClassStyle[], y: number) {
  items.forEach((cl, i) => {
    const x = M + (i % 2) * 90;
    const yy = y + Math.floor(i / 2) * 8;
    const box: Box = [x, yy - 4, 7, 5];
    c.fill(box[0], box[1], box[2], box[3], cl.color);
    c.hatch([box], box, cl.hatch, 1.2);
    c.stroke(box[0], box[1], box[2], box[3], 0.2);
    c.text(x + 9, yy, 9, cl.label);
  });
}

/** Faixas iguais de espessura entre o mínimo e o máximo finitos; null sem nenhum valor. Faixa única quando constante. */
export function thicknessBins(values: Iterable<number>, count: number) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values)
    if (Number.isFinite(v)) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  if (lo > hi) return null;
  const step = (hi - lo) / count || 1;
  return { lo, hi, step, bin: (v: number) => Math.min(count - 1, Math.floor((v - lo) / step)) };
}

function thicknessPage(input: ReportInput, f: ReportFacade): PageCanvas {
  const c = new PageCanvas();
  header(c, input, f.nome, 'Mapa de espessura do revestimento');
  const g = sampleGrid(f.surface);
  const t = f.surface.t;
  const bins = g
    ? thicknessBins(
        g.cell.map((i) => t[i]!),
        RAMP.length,
      )
    : null;
  if (!g || !bins) {
    c.text(M, NOTE_Y, 10, 'Sem espessura calculada (faltam medidas).');
    return c;
  }
  const { lo, step, bin } = bins;
  const { w, h } = fit(g, PAGE_W - 2 * M, MAP_MAX_H_THICK);
  const x0 = (PAGE_W - w) / 2;
  const y0 = MAP_TOP;
  RAMP.forEach((color, b) => {
    c.fillRects(
      runs(g, x0, y0, w, h, (i) => Number.isFinite(t[i]!) && bin(t[i]!) === b),
      color,
    );
  });
  c.hatch(
    runs(g, x0, y0, w, h, (i) => !Number.isFinite(t[i]!)),
    [x0, y0, w, h],
    'dots',
  );
  c.stroke(x0, y0, w, h, 0.3);
  RAMP.forEach((color, b) => {
    const x = M + (b % 3) * 60;
    const yy = y0 + h + 8 + Math.floor(b / 3) * 8;
    c.fill(x, yy - 4, 7, 5, color);
    c.stroke(x, yy - 4, 7, 5, 0.2);
    c.text(x + 9, yy, 9, `${num(lo + b * step, 1)} a ${num(lo + (b + 1) * step, 1)} mm`);
  });
  c.text(M, y0 + h + 28, 8.5, 'Pontilhado: sem espessura (sem dado ou vão).', { color: MUTED });
  return c;
}

const COLS = [
  { x: M, label: 'Pavimento', right: false, at: 1 },
  { x: 85, label: 'Arame', right: false, at: 2 },
  { x: 112, label: 'Ponto de medição', right: false, at: 4 },
  { x: 155, label: 'Medida (mm)', right: true, at: 5 },
  { x: PAGE_W - M, label: 'Data', right: true, at: 6 },
] as const;

function pointPages(input: ReportInput, f: ReportFacade): PageCanvas[] {
  const pages: PageCanvas[] = [];
  const total = Math.max(1, Math.ceil(f.pontos.length / ROWS_PER_PAGE));
  const shown = Math.min(total, POINT_PAGES_PER_FACADE);
  for (let p = 0; p < shown; p++) {
    const c = new PageCanvas();
    header(c, input, f.nome, `Pontos medidos (${p + 1} de ${shown})`);
    for (const col of COLS)
      c.text(col.x, 49, 8.5, col.label, { bold: true, align: col.right ? 'right' : 'left' });
    const slice = f.pontos.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE);
    slice.forEach((row, i) => {
      const y = 55 + i * 4.4;
      for (const col of COLS) {
        const text = clip(cellText(row[col.at], 0), 28);
        c.text(col.x, y, 8, text, { align: col.right ? 'right' : 'left' });
      }
    });
    if (slice.length === 0) c.text(M, 58, 9, 'Nenhum ponto medido nesta fachada.');
    if (p === shown - 1 && total > shown) {
      c.text(
        M,
        PAGE_H - 22,
        8,
        `Tabela limitada a ${shown} páginas (${shown * ROWS_PER_PAGE} de ${f.pontos.length} pontos); o CSV traz todos.`,
        {
          color: MUTED,
        },
      );
    }
    pages.push(c);
  }
  return pages;
}

/** PDF do relatório: por fachada, resumo, mapa de classes, mapa de espessura e pontos. */
export function buildReport(input: ReportInput): ReportResult {
  if (input.fachadas.length === 0)
    return { ok: false, error: 'O projeto não tem fachadas para o relatório.' };
  const pages: PageCanvas[] = [];
  for (const f of input.fachadas) {
    pages.push(
      summaryPage(input, f),
      classPage(input, f),
      thicknessPage(input, f),
      ...pointPages(input, f),
    );
    if (pages.length > MAX_REPORT_PAGES) {
      return {
        ok: false,
        error: `O relatório passaria de ${MAX_REPORT_PAGES} páginas: gere por menos fachadas.`,
      };
    }
  }
  pages.forEach((c, i) => {
    const t = `Fassad · página ${i + 1} de ${pages.length} · valores calculados a partir do levantamento; confira antes de usar`;
    c.text(PAGE_W / 2 - textWidth(t, 7) / 2, PAGE_H - 10, 7, t, { color: MUTED });
  });
  return { ok: true, bytes: assemblePdf(pages.map((c) => c.content)) };
}
