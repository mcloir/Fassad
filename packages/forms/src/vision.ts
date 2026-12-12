/**
 * Visão da foto do formulário (ADR 0010), sobre tons de cinza: acha os quatro marcadores, corrige
 * a perspectiva e mede a tinta de cada caixa. Só mede; não reconhece dígito (decisão do ADR).
 * Limites de tamanho valem antes de qualquer alocação.
 */
import { MARKER_CENTERS, PAGE_H, PAGE_W, type Rect } from './layout';

export interface Gray {
  w: number;
  h: number;
  data: Uint8Array;
}

export interface Pt {
  x: number;
  y: number;
}

/** Teto de pixels da foto (25 milhões) e da página retificada. */
export const MAX_PIXELS = 25_000_000;
export const WORK_SIDE = 1000;

/** Limiar de Otsu (0..255): pixels abaixo dele são tinta. */
export function otsu(data: Uint8Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < data.length; i++) hist[data[i]!]!++;
  const total = data.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t]!;
  let wB = 0;
  let sumB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t]!;
    const diff = sumB / wB - (sum - sumB) / wF;
    const between = wB * wF * diff * diff;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

function downscale(g: Gray, side: number): { img: Gray; scale: number } {
  const scale = Math.max(1, Math.ceil(Math.max(g.w, g.h) / side));
  if (scale === 1) return { img: g, scale };
  const w = Math.floor(g.w / scale);
  const h = Math.floor(g.h / scale);
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++) s += g.data[(y * scale + dy) * g.w + x * scale + dx]!;
      data[y * w + x] = Math.round(s / (scale * scale));
    }
  }
  return { img: { w, h, data }, scale };
}

interface Blob {
  area: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
}

/** Teto de candidatos a marcador: acima disso a imagem é ruído e a leitura é recusada. */
const MAX_CANDIDATES = 2000;

/**
 * Componentes conexos (4 vizinhos) de tinta, com pilha própria: sem recursão nem estouro. Só
 * guarda os que cabem como marcador; devolve null se forem candidatos demais (ruído).
 */
function blobs(img: Gray, threshold: number, minSide: number, maxSide: number): Blob[] | null {
  const { w, h, data } = img;
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const out: Blob[] = [];
  const push = (q: number, sp: number) => {
    if (seen[q] || data[q]! >= threshold) return sp;
    seen[q] = 1;
    stack[sp] = q;
    return sp + 1;
  };
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || data[start]! >= threshold) continue;
    let sp = push(start, 0);
    const b: Blob = { area: 0, x0: w, y0: h, x1: 0, y1: 0, cx: 0, cy: 0 };
    while (sp > 0) {
      const p = stack[--sp]!;
      const x = p % w;
      const y = (p - x) / w;
      b.area++;
      b.cx += x;
      b.cy += y;
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      if (x > 0) sp = push(p - 1, sp);
      if (x < w - 1) sp = push(p + 1, sp);
      if (y > 0) sp = push(p - w, sp);
      if (y < h - 1) sp = push(p + w, sp);
    }
    const bw = b.x1 - b.x0 + 1;
    const bh = b.y1 - b.y0 + 1;
    if (bw < minSide || bh < minSide || bw > maxSide || bh > maxSide) continue;
    if (out.push(b) > MAX_CANDIDATES) return null;
  }
  return out;
}

export type Markers = { ok: true; corners: Pt[] } | { ok: false; error: string };

const NOT_FOUND =
  'Não encontrei os quatro marcadores dos cantos da folha. Fotografe a folha inteira, de frente e com boa luz.';

/**
 * Quatro marcadores (blocos escuros quadrados e cheios): um por canto da foto, na ordem superior
 * esquerdo, superior direito, inferior direito, inferior esquerdo, em pixels da foto original.
 */
export function findMarkers(g: Gray): Markers {
  if (g.w < 50 || g.h < 50 || g.w * g.h > MAX_PIXELS)
    return { ok: false, error: 'A foto é pequena demais ou grande demais.' };
  const { img, scale } = downscale(g, WORK_SIDE);
  const t = otsu(img.data);
  const minSide = Math.max(4, Math.min(img.w, img.h) * 0.012);
  const maxSide = Math.max(img.w, img.h) * 0.2;
  const found = blobs(img, t, minSide, maxSide);
  if (!found) return { ok: false, error: NOT_FOUND };
  const squares = found.filter((b) => {
    const bw = b.x1 - b.x0 + 1;
    const bh = b.y1 - b.y0 + 1;
    return (
      bw >= minSide &&
      bh >= minSide &&
      bw <= maxSide &&
      bh <= maxSide &&
      b.area / (bw * bh) > 0.75 &&
      bw / bh > 0.6 &&
      bw / bh < 1.67
    );
  });
  if (squares.length < 4) return { ok: false, error: NOT_FOUND };
  const pts = squares.map((b) => ({
    x: b.cx / b.area,
    y: b.cy / b.area,
    size: Math.max(b.x1 - b.x0, b.y1 - b.y0) + 1,
  }));
  const pick = (score: (p: Pt) => number) => pts.reduce((a, p) => (score(p) < score(a) ? p : a));
  const quad = [
    pick((p) => p.x + p.y),
    pick((p) => -(p.x - p.y)),
    pick((p) => -(p.x + p.y)),
    pick((p) => p.x - p.y),
  ];
  const sizes = quad.map((q) => q.size);
  if (new Set(quad).size < 4 || Math.max(...sizes) > 2 * Math.min(...sizes))
    return { ok: false, error: NOT_FOUND };
  const centers = quad.map((q) => ({ x: (q.x + 0.5) * scale, y: (q.y + 0.5) * scale }));
  return isConvex(centers) ? { ok: true, corners: centers } : { ok: false, error: NOT_FOUND };
}

function isConvex(p: Pt[]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % 4]!;
    const c = p[(i + 2) % 4]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) return false;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

/** Homografia (3×3, linha a linha) que leva os 4 pontos `from` aos 4 pontos `to`; null se degenerada. */
export function homography(from: Pt[], to: Pt[]): number[] | null {
  const m: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i]!;
    const { x: u, y: v } = to[i]!;
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    m.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    if (Math.abs(m[p]![c]!) < 1e-12) return null;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = m[r]![c]! / m[c]![c]!;
      for (let k = c; k < 9; k++) m[r]![k] = m[r]![k]! - f * m[c]![k]!;
    }
  }
  return [...Array.from({ length: 8 }, (_, i) => m[i]![8]! / m[i]![i]!), 1];
}

export const apply = (h: number[], p: Pt): Pt => {
  const d = h[6]! * p.x + h[7]! * p.y + h[8]!;
  return { x: (h[0]! * p.x + h[1]! * p.y + h[2]!) / d, y: (h[3]! * p.x + h[4]! * p.y + h[5]!) / d };
};

function sample(g: Gray, x: number, y: number): number {
  if (x < 0 || y < 0 || x > g.w - 1 || y > g.h - 1) return 255;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(g.w - 1, x0 + 1);
  const y1 = Math.min(g.h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (xx: number, yy: number) => g.data[yy * g.w + xx]!;
  return (
    at(x0, y0) * (1 - fx) * (1 - fy) +
    at(x1, y0) * fx * (1 - fy) +
    at(x0, y1) * (1 - fx) * fy +
    at(x1, y1) * fx * fy
  );
}

/** Página retificada: a foto levada às medidas nominais da folha, `ppm` pixels por mm. */
export function rectify(photo: Gray, corners: Pt[], ppm: number): Gray | null {
  const h = homography(MARKER_CENTERS, corners);
  if (!h) return null;
  const w = Math.round(PAGE_W * ppm);
  const ht = Math.round(PAGE_H * ppm);
  const data = new Uint8Array(w * ht);
  for (let y = 0; y < ht; y++) {
    for (let x = 0; x < w; x++) {
      const p = apply(h, { x: x / ppm, y: y / ppm });
      data[y * w + x] = Math.round(sample(photo, p.x, p.y));
    }
  }
  return { w, h: ht, data };
}

export type Ink = 'blank' | 'unsure' | 'filled';

export interface BoxInk {
  ratio: number;
  state: Ink;
}

/** Frações de tinta: abaixo de BLANK é papel; acima de FILLED há algo escrito. */
export const INK_BLANK = 0.015;
export const INK_FILLED = 0.04;
/** Margem (mm) tirada de cada lado da caixa para não contar a borda impressa. */
const INNER = 1.1;

/** Tinta de uma caixa na página retificada (limiar de Otsu da própria página). */
export function boxInk(page: Gray, box: Rect, ppm: number, threshold: number): BoxInk {
  const x0 = Math.round((box.x + INNER) * ppm);
  const x1 = Math.round((box.x + box.w - INNER) * ppm);
  const y0 = Math.round((box.y + INNER) * ppm);
  const y1 = Math.round((box.y + box.h - INNER) * ppm);
  let dark = 0;
  let total = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      total++;
      if (page.data[y * page.w + x]! < threshold) dark++;
    }
  }
  const ratio = total === 0 ? 0 : dark / total;
  return { ratio, state: ratio < INK_BLANK ? 'blank' : ratio >= INK_FILLED ? 'filled' : 'unsure' };
}

/** Recorte de uma região (mm) da página retificada, com margem. */
export function crop(page: Gray, r: Rect, ppm: number, pad = 1.5): Gray {
  const x0 = Math.max(0, Math.round((r.x - pad) * ppm));
  const y0 = Math.max(0, Math.round((r.y - pad) * ppm));
  const x1 = Math.min(page.w, Math.round((r.x + r.w + pad) * ppm));
  const y1 = Math.min(page.h, Math.round((r.y + r.h + pad) * ppm));
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) data[y * w + x] = page.data[(y0 + y) * page.w + x0 + x] ?? 255;
  return { w, h, data };
}

/** União das caixas de um campo. */
export function union(boxes: readonly Rect[]): Rect {
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
