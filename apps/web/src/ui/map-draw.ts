/**
 * Desenho do mapa da fachada num canvas, com as cores do tema lidas das variáveis CSS (nunca
 * hexadecimal escrito à mão). Adaptador de tela: o cálculo vem pronto do `core`.
 */
import { columns, KIND, rows, type Surface } from '@fassad/core';
import { KIND_STYLES, type Hatch } from './classes';
import { HEAT_COLORS } from './fixed-colors';

/** `heat` = mapa de calor (mais fino → mais espesso, ADR 0028); `thickness` = rampa de uma cor. */
export type MapMode = 'heat' | 'thickness' | 'classes';

const css = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim();

/** Faixa de espessura do mapa de calor: do menor ao maior `t` com dado (null sem nenhum). */
export function thicknessRange(s: Surface): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of s.t) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo <= hi ? [lo, hi] : null;
}

function hatchPattern(ctx: CanvasRenderingContext2D, hatch: Hatch, ink: string) {
  if (hatch === 'none' || hatch === 'outline') return null;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 8;
  const t = tile.getContext('2d')!;
  t.strokeStyle = ink;
  t.fillStyle = ink;
  t.lineWidth = 1;
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    t.beginPath();
    t.moveTo(x0, y0);
    t.lineTo(x1, y1);
    t.stroke();
  };
  if (hatch === 'diagonal' || hatch === 'cross') {
    line(0, 8, 8, 0);
    line(-4, 4, 4, -4);
    line(4, 12, 12, 4);
  }
  if (hatch === 'cross') {
    line(0, 0, 8, 8);
    line(-4, 4, 4, 12);
    line(4, -4, 12, 4);
  }
  if (hatch === 'vertical') {
    t.lineWidth = 3;
    line(1.5, 0, 1.5, 8);
    line(5.5, 0, 5.5, 8);
  }
  if (hatch === 'dots') t.fillRect(3, 3, 2, 2);
  return ctx.createPattern(tile, 'repeat');
}

/** Cor da rampa de uma cor só: do neutro claro (f = 0) ao destaque do tema (f = 1). */
const ramp = (from: string, to: string, f: number) =>
  `color-mix(in srgb, ${to} ${Math.round(f * 100)}%, ${from})`;

interface Frame {
  ctx: CanvasRenderingContext2D;
  s: Surface;
  nx: number;
  ny: number;
  height: number;
  /** Px por mm na horizontal e na vertical (iguais, salvo quando o mapa é esticado). */
  sx: number;
  sy: number;
  ink: string;
}

const px = (f: Frame, mmX: number) => mmX * f.sx;
const py = (f: Frame, mmY: number) => f.height - mmY * f.sy;

/** Caminho com o retângulo das células [c0, c1) da linha r. */
function addRun(f: Frame, c0: number, c1: number, r: number) {
  const x = px(f, f.s.xs[c0]!);
  const y = py(f, f.s.ys[r + 1]!);
  f.ctx.rect(x, y, px(f, f.s.xs[c1]!) - x, py(f, f.s.ys[r]!) - y);
}

/** Caminho com todas as células de uma classe, juntando vizinhas na linha (menos chamadas). */
function addKind(f: Frame, kind: number) {
  f.ctx.beginPath();
  for (let r = 0; r < f.ny; r++) {
    for (let c = 0; c < f.nx;) {
      if (f.s.kind[r * f.nx + c] !== kind) {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < f.nx && f.s.kind[r * f.nx + end] === kind) end++;
      addRun(f, c, end, r);
      c = end;
    }
  }
}

function drawKinds(f: Frame, canvas: HTMLCanvasElement, mode: MapMode) {
  for (const style of KIND_STYLES) {
    const byRamp = mode !== 'classes' && style.kind >= KIND.cut;
    if (style.kind === KIND.opening || byRamp) continue;
    addKind(f, style.kind);
    f.ctx.fillStyle = style.series
      ? css(canvas, `--color-series-${style.series}`)
      : css(canvas, '--color-slate-200');
    f.ctx.fill();
    const hatched = mode === 'classes' || style.kind === KIND.noData;
    const pattern = hatched ? hatchPattern(f.ctx, style.hatch, f.ink) : null;
    if (pattern) {
      f.ctx.fillStyle = pattern;
      f.ctx.fill();
    }
  }
}

/** Passos da rampa: células na mesma faixa de espessura viram um só caminho e um só preenchimento. */
const RAMP_STEPS = 64;

/** Cor do mapa de calor: do mais fino (vermelho, f = 0) ao mais espesso (verde, f = 1), por âmbar. */
const heat = (c: [string, string, string], f: number) =>
  f < 0.5 ? ramp(c[0], c[1], f * 2) : ramp(c[1], c[2], (f - 0.5) * 2);

function drawRamp(f: Frame, canvas: HTMLCanvasElement, mode: MapMode) {
  const range = thicknessRange(f.s);
  if (!range) return;
  const light = css(canvas, '--color-slate-300');
  const strong = css(canvas, '--color-accent');
  const stops: [string, string, string] = [HEAT_COLORS.thin, HEAT_COLORS.mid, HEAT_COLORS.thick];
  const span = range[1] - range[0] || 1;
  const paths = Array.from({ length: RAMP_STEPS }, () => new Path2D());
  for (let r = 0; r < f.ny; r++) {
    for (let c = 0; c < f.nx; c++) {
      const t = f.s.t[r * f.nx + c]!;
      if (!Number.isFinite(t)) continue;
      const step = Math.min(RAMP_STEPS - 1, Math.floor(((t - range[0]) / span) * RAMP_STEPS));
      const x = px(f, f.s.xs[c]!);
      const y = py(f, f.s.ys[r + 1]!);
      paths[step]!.rect(x, y, px(f, f.s.xs[c + 1]!) - x + 0.5, py(f, f.s.ys[r]!) - y + 0.5);
    }
  }
  paths.forEach((path, i) => {
    const at = (i + 0.5) / RAMP_STEPS;
    f.ctx.fillStyle = mode === 'heat' ? heat(stops, at) : ramp(light, strong, at);
    f.ctx.fill(path);
  });
}

/** Vãos: preenchimento do cartão e contorno só nas bordas externas (sem linhas internas). */
function drawOpenings(f: Frame, canvas: HTMLCanvasElement) {
  const { nx, ny, s, ctx } = f;
  const open = (r: number, c: number) =>
    r >= 0 && r < ny && c >= 0 && c < nx && s.kind[r * nx + c] === KIND.opening;
  ctx.fillStyle = css(canvas, '--color-surface');
  ctx.strokeStyle = f.ink;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) if (open(r, c)) addRun(f, c, c + 1, r);
  ctx.fill();
  ctx.beginPath();
  for (let r = 0; r < ny; r++) {
    for (let c = 0; c < nx; c++) {
      if (!open(r, c)) continue;
      const [x0, x1] = [px(f, s.xs[c]!), px(f, s.xs[c + 1]!)];
      const [y0, y1] = [py(f, s.ys[r + 1]!), py(f, s.ys[r]!)];
      const edge = (ax: number, ay: number, bx: number, by: number) => {
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      };
      if (!open(r, c - 1)) edge(x0, y0, x0, y1);
      if (!open(r, c + 1)) edge(x1, y0, x1, y1);
      if (!open(r + 1, c)) edge(x0, y0, x1, y0);
      if (!open(r - 1, c)) edge(x0, y1, x1, y1);
    }
  }
  ctx.stroke();
}

/** Limites do canvas: abaixo dos máximos dos navegadores. */
const MAX_CANVAS_SIDE = 4096;
const MAX_CANVAS_AREA = 16_000_000;

/**
 * Desenha a superfície com `width` px CSS de largura e altura proporcional (ou `heightPx`, se o mapa for
 * esticado), na resolução do aparelho (`dpr`), para ficar nítido. Devolve a altura em px CSS.
 */
export function drawMap(
  canvas: HTMLCanvasElement,
  s: Surface,
  mode: MapMode,
  width: number,
  dpr: number,
  heightPx?: number,
) {
  const sx = width / s.widthMm;
  const height = Math.max(1, Math.round(heightPx ?? s.heightMm * sx));
  const sy = height / s.heightMm;
  // Limite do canvas (lado e área), para proporção extrema não derrubar o desenho.
  const ratio = Math.min(
    dpr,
    MAX_CANVAS_SIDE / width,
    MAX_CANVAS_SIDE / height,
    Math.sqrt(MAX_CANVAS_AREA / (width * height)),
  );
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) return 0;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const f: Frame = {
    ctx,
    s,
    nx: columns(s),
    ny: rows(s),
    height,
    sx,
    sy,
    ink: getComputedStyle(canvas).color,
  };
  f.ctx.clearRect(0, 0, width, height);
  drawKinds(f, canvas, mode);
  if (mode !== 'classes') drawRamp(f, canvas, mode);
  drawOpenings(f, canvas);
  return height;
}

/** Cores da rampa para a legenda do mapa de calor (tokens, como no canvas). */
export const RAMP_GRADIENT =
  'linear-gradient(to right, var(--color-slate-300), var(--color-accent))';

/** Rampa do mapa de calor para a legenda: do mais fino ao mais espesso. */
export const HEAT_GRADIENT = `linear-gradient(to right, ${HEAT_COLORS.thin}, ${HEAT_COLORS.mid}, ${HEAT_COLORS.thick})`;
