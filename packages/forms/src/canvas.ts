/**
 * Pincel de página para o relatório (ADR 0011): mm com origem no canto superior esquerdo, cores
 * fixas (papel branco) e hachuras, escrevendo operadores de PDF. Texto reduzido a Latin-1.
 */
import { PAGE_H } from './layout';
import { n, pdfText, PT } from './pdf-doc';

export type Rgb = readonly [number, number, number];
export type HatchKind = 'none' | 'diagonal' | 'cross' | 'vertical' | 'dots';

const BLACK: Rgb = [0, 0, 0];
const col = (c: Rgb) => `${c.map((v) => n(v)).join(' ')}`;
const px = (x: number) => n(x * PT);
const py = (y: number) => n((PAGE_H - y) * PT);

/** Largura aproximada de Helvetica (mm): dígitos 0,556 em; o resto 0,5 em. */
export function textWidth(text: string, size: number): number {
  let em = 0;
  for (const ch of text)
    em += ch >= '0' && ch <= '9' ? 0.556 : ch === ' ' || ch === '.' || ch === ',' ? 0.28 : 0.5;
  return em * size * (25.4 / 72);
}

export class PageCanvas {
  private out = '';

  get content(): string {
    return this.out;
  }

  fill(x: number, y: number, w: number, h: number, c: Rgb) {
    this.out += `${col(c)} rg ${px(x)} ${py(y + h)} ${n(w * PT)} ${n(h * PT)} re f\n`;
  }

  stroke(x: number, y: number, w: number, h: number, lw = 0.25, c: Rgb = BLACK) {
    this.out += `${col(c)} RG ${n(lw)} w ${px(x)} ${py(y + h)} ${n(w * PT)} ${n(h * PT)} re S\n`;
  }

  line(x1: number, y1: number, x2: number, y2: number, lw = 0.25, c: Rgb = BLACK) {
    this.out += `${col(c)} RG ${n(lw)} w ${px(x1)} ${py(y1)} m ${px(x2)} ${py(y2)} l S\n`;
  }

  text(
    x: number,
    y: number,
    size: number,
    text: string,
    o: { bold?: boolean; align?: 'left' | 'right'; color?: Rgb } = {},
  ) {
    const w = textWidth(text, size);
    const at = o.align === 'right' ? x - w : x;
    this.out += `BT ${col(o.color ?? BLACK)} rg /${o.bold ? 'F2' : 'F1'} ${n(size)} Tf ${px(at)} ${py(y)} Td ${pdfText(text)} Tj ET\n`;
  }

  /** Vários retângulos de uma vez (um só caminho): preenchimento e/ou recorte para hachura. */
  rects(list: readonly (readonly [number, number, number, number])[]): string {
    return list
      .map(([x, y, w, h]) => `${px(x)} ${py(y + h)} ${n(w * PT)} ${n(h * PT)} re`)
      .join(' ');
  }

  fillRects(list: readonly (readonly [number, number, number, number])[], c: Rgb) {
    if (list.length) this.out += `${col(c)} rg ${this.rects(list)} f\n`;
  }

  /** Hachura (linhas pretas finas) só dentro das áreas dadas. */
  hatch(
    list: readonly (readonly [number, number, number, number])[],
    box: readonly [number, number, number, number],
    kind: HatchKind,
    gap = 1.6,
  ) {
    if (kind === 'none' || list.length === 0) return;
    const [bx, by, bw, bh] = box;
    this.out += `q ${this.rects(list)} W n 0 G 0.15 w 0 g\n`;
    const diag = (dir: 1 | -1) => {
      for (let k = -bh; k <= bw; k += gap) {
        const x1 = bx + k;
        const x2 = bx + k + bh;
        this.out +=
          dir === 1
            ? `${px(x1)} ${py(by + bh)} m ${px(x2)} ${py(by)} l S\n`
            : `${px(x2)} ${py(by + bh)} m ${px(x1)} ${py(by)} l S\n`;
      }
    };
    if (kind === 'diagonal' || kind === 'cross') diag(1);
    if (kind === 'cross') diag(-1);
    if (kind === 'vertical') {
      for (let x = bx; x <= bx + bw; x += gap)
        this.out += `${px(x)} ${py(by + bh)} m ${px(x)} ${py(by)} l S\n`;
    }
    if (kind === 'dots') {
      for (let y = by; y <= by + bh; y += gap) {
        for (let x = bx; x <= bx + bw; x += gap)
          this.out += `${px(x)} ${py(y)} ${n(0.25 * PT)} ${n(0.25 * PT)} re f\n`;
      }
    }
    this.out += 'Q\n';
  }
}
