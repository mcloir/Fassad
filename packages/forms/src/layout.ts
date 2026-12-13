/**
 * Layout do formulário de campo (ADR 0010): folhas A4 com marcadores, QR, caixas por dígito para
 * a distância entre arames e para as medidas (arame × pavimento × base). Tudo em mm, origem no
 * canto superior esquerdo da folha. O mesmo layout gera o PDF e localiza as caixas na foto.
 */
import { buildQrPayload, isQrId } from './qr-payload';
import {
  appliesTo,
  sortedFloors,
  sortedWires,
  surveyPoints,
  type Base,
  type Facade,
  type MeasurementPoint,
  type Profile,
} from '@fassad/core';

export const PAGE_W = 210;
export const PAGE_H = 297;
export const MAX_PAGES = 200;
export const DIST_DIGITS = 5;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FormField {
  /** `d:<arame>` (distância ao anterior) ou `m:<arame>:<pavimento>:<base>` (medida). */
  key: string;
  kind: 'dist' | 'med';
  wireId: string;
  floorId: string | null;
  base: Base | null;
  digits: number;
  /** Uma caixa por dígito, da esquerda para a direita. */
  boxes: Rect[];
  /** Valor previsto (mm) impresso ao lado, só na distância. */
  expectedMm: number | null;
}

export interface FormText {
  x: number;
  y: number;
  size: number;
  text: string;
  bold?: boolean;
  align?: 'left' | 'right' | 'center';
}

export interface FormPage {
  index: number;
  total: number;
  kind: 'dist' | 'med';
  qrPayload: string;
  /** Impressão digital do layout da folha (integridade, não segurança): chaves dos campos e dígitos. */
  fingerprint: string;
  qrRect: Rect;
  markers: Rect[];
  texts: FormText[];
  fields: FormField[];
  /** Campo de observação em papel (não é lido). */
  notesRect: Rect;
}

export type FormLayout = { ok: true; pages: FormPage[] } | { ok: false; error: string };

const BOX_W = 5.2;
const BOX_H = 7;
const BOX_GAP = 0.8;
const ROW_H = 9.5;
const BODY_TOP = 44;
const BODY_BOTTOM = 258;
const MARK = 8;

const MARKERS: Rect[] = [
  { x: 6, y: 6, w: MARK, h: MARK },
  { x: PAGE_W - 6 - MARK, y: 6, w: MARK, h: MARK },
  { x: PAGE_W - 6 - MARK, y: PAGE_H - 6 - MARK, w: MARK, h: MARK },
  { x: 6, y: PAGE_H - 6 - MARK, w: MARK, h: MARK },
];

/** Centros nominais dos marcadores (superior esquerdo, superior direito, inferior direito, inferior esquerdo). */
export const MARKER_CENTERS = MARKERS.map((m) => ({ x: m.x + m.w / 2, y: m.y + m.h / 2 }));

export const fieldWidth = (digits: number) => digits * BOX_W + (digits - 1) * BOX_GAP;

function boxes(x: number, y: number, digits: number): Rect[] {
  return Array.from({ length: digits }, (_, i) => ({
    x: x + i * (BOX_W + BOX_GAP),
    y,
    w: BOX_W,
    h: BOX_H,
  }));
}

const digitsOf = (n: number) => String(Math.trunc(Math.abs(n))).length;

/** Dígitos das medidas: os do teto de medida do perfil (mínimo 3, máximo 5). */
export function measureDigits(profile: Profile): number {
  const ceiling = profile.levantamento.medidaMaximaMm;
  return Math.min(5, Math.max(3, ceiling === null ? 4 : digitsOf(ceiling)));
}

/** FNV-1a de 32 bits em base 36 (8 caracteres). */
export function fingerprintOf(parts: readonly string[]): string {
  let h = 0x811c9dc5;
  for (const ch of parts.join('|')) {
    h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(8, '0');
}

const chunk = <T>(list: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

interface Ctx {
  projectId: string;
  facade: Facade;
  total: number;
  pages: FormPage[];
}

function newPage(c: Ctx, kind: 'dist' | 'med', title: string): FormPage {
  const index = c.pages.length + 1;
  const page: FormPage = {
    index,
    total: c.total,
    kind,
    qrPayload: '',
    fingerprint: '',
    qrRect: { x: 166, y: 8, w: 24, h: 24 },
    markers: MARKERS,
    texts: [
      { x: 18, y: 14, size: 13, text: 'Fassad: formulário de campo', bold: true },
      { x: 18, y: 21, size: 10, text: `Fachada: ${c.facade.nome}` },
      { x: 18, y: 27, size: 10, text: `Folha ${index} de ${c.total}: ${title}`, bold: true },
      {
        x: 18,
        y: 35,
        size: 7.5,
        text: 'Um dígito por caixa, número inteiro em milímetros, alinhado à direita. Deixe em branco o que não foi medido.',
      },
      { x: 18, y: 270, size: 8, text: 'Observações:' },
    ],
    fields: [],
    notesRect: { x: 18, y: 272, w: 174, h: 10 },
  };
  c.pages.push(page);
  return page;
}

/** Largura útil da grade de medidas (mm) e alturas de cabeçalho das tabelas, em mm. */
const GRID_WIDTH = 160;
const DIST_HEADER = 8;
const MEASURE_HEADER = 14;

/** Capacidade de uma folha: única fonte do total de folhas e da paginação. */
function capacity(digits: number, bases: number) {
  const body = BODY_BOTTOM - BODY_TOP;
  return {
    distRows: Math.floor((body - DIST_HEADER) / ROW_H),
    floorsPerPage: Math.max(1, Math.floor(GRID_WIDTH / ((fieldWidth(digits) + 2) * bases))),
    measureRows: Math.floor((body - MEASURE_HEADER) / ROW_H),
  };
}

function distancePages(
  c: Ctx,
  wires: ReturnType<typeof sortedWires>,
  cap: ReturnType<typeof capacity>,
) {
  for (const group of chunk(wires.slice(1), cap.distRows)) {
    const page = newPage(c, 'dist', 'distância de cada arame ao anterior (mm)');
    page.texts.push(
      { x: 18, y: BODY_TOP, size: 8, text: 'Arame', bold: true },
      { x: 70, y: BODY_TOP, size: 8, text: 'Previsto (mm)', bold: true, align: 'right' },
      { x: 80, y: BODY_TOP, size: 8, text: 'Medido (mm)', bold: true },
    );
    group.forEach((w, i) => {
      const y = BODY_TOP + 4 + i * ROW_H;
      const prev = wires[wires.findIndex((x) => x.id === w.id) - 1]!;
      const expected = w.xMm - prev.xMm;
      page.texts.push(
        { x: 18, y: y + 5, size: 10, text: `${w.rotulo} (depois de ${prev.rotulo})` },
        { x: 70, y: y + 5, size: 9, text: String(Math.round(expected)), align: 'right' },
      );
      page.fields.push({
        key: `d:${w.id}`,
        kind: 'dist',
        wireId: w.id,
        floorId: null,
        base: null,
        digits: DIST_DIGITS,
        boxes: boxes(80, y, DIST_DIGITS),
        expectedMm: Math.round(expected),
      });
    });
  }
}

function measurePages(
  c: Ctx,
  wires: ReturnType<typeof sortedWires>,
  bases: MeasurementPoint[],
  digits: number,
  cap: ReturnType<typeof capacity>,
) {
  const fieldW = fieldWidth(digits) + 2;
  for (const floors of chunk(sortedFloors(c.facade), cap.floorsPerPage)) {
    for (const rowGroup of chunk(wires, cap.measureRows)) {
      const page = newPage(c, 'med', 'medidas do arame à base (mm)');
      page.texts.push({ x: 18, y: BODY_TOP + 6, size: 8, text: 'Arame', bold: true });
      floors.forEach((fl, fi) => {
        const x0 = 34 + fi * fieldW * bases.length;
        page.texts.push({ x: x0, y: BODY_TOP, size: 8, text: fl.nome, bold: true });
        // Com mais de um ponto de medição, cada coluna traz o nome do ponto (ADR 0021).
        if (bases.length > 1) {
          bases.forEach((b, bi) => {
            if (!appliesTo(fl, b)) return;
            const room = Math.max(3, Math.floor(fieldW / 1.2));
            const label = b.nome.slice(0, room);
            page.texts.push({ x: x0 + bi * fieldW, y: BODY_TOP + 6, size: 6, text: label });
          });
        }
      });
      rowGroup.forEach((w, ri) => {
        const y = BODY_TOP + 9 + ri * ROW_H;
        page.texts.push({ x: 18, y: y + 5, size: 10, text: w.rotulo });
        floors.forEach((fl, fi) =>
          bases.forEach((b, bi) => {
            if (!appliesTo(fl, b)) return;
            page.fields.push({
              key: `m:${w.id}:${fl.id}:${b.id}`,
              kind: 'med',
              wireId: w.id,
              floorId: fl.id,
              base: b.id as Base,
              digits,
              boxes: boxes(34 + fi * fieldW * bases.length + bi * fieldW, y, digits),
              expectedMm: null,
            });
          }),
        );
      });
    }
  }
}

/** Layout de todas as folhas da fachada; recusa mais de MAX_PAGES folhas ou fachada sem arames. */
export function buildFormLayout(input: {
  projectId: string;
  facade: Facade;
  profile: Profile;
}): FormLayout {
  const { facade, profile } = input;
  const wires = sortedWires(facade);
  if (wires.length === 0 || facade.pavimentos.length === 0) {
    return {
      ok: false,
      error: 'A fachada precisa de arames e pavimentos para gerar o formulário.',
    };
  }
  // Uma coluna por ponto de medição colhido (ADR 0021); legado: só a alvenaria (ADR 0016).
  const bases = surveyPoints(facade.pontosMedicao);
  const digits = measureDigits(profile);
  const cap = capacity(digits, bases.length);
  const dist = Math.ceil(Math.max(0, wires.length - 1) / cap.distRows);
  const total =
    dist +
    Math.ceil(facade.pavimentos.length / cap.floorsPerPage) *
      Math.ceil(wires.length / cap.measureRows);
  if (total > MAX_PAGES) {
    return {
      ok: false,
      error: `O formulário teria ${total} folhas (máximo ${MAX_PAGES}): divida a fachada.`,
    };
  }
  if (!isQrId(input.projectId) || !isQrId(facade.id)) {
    return { ok: false, error: 'Identificador de projeto ou fachada inválido para o QR da folha.' };
  }
  const c: Ctx = { projectId: input.projectId, facade, total, pages: [] };
  distancePages(c, wires, cap);
  measurePages(c, wires, bases, digits, cap);
  for (const p of c.pages) {
    p.fingerprint = fingerprintOf([p.kind, ...p.fields.map((f) => `${f.key}/${f.digits}`)]);
    p.qrPayload = buildQrPayload({
      project: c.projectId,
      facade: c.facade.id,
      index: p.index,
      total: c.total,
      code: p.fingerprint,
    });
    p.texts.push({ x: 192, y: 35, size: 7.5, text: `Código ${p.fingerprint}`, align: 'right' });
  }
  return { ok: true, pages: c.pages };
}
