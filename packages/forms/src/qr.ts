/**
 * Gerador de QR Code (ISO/IEC 18004) para o identificador da folha: modo byte, correção M,
 * versões 1 a 10 (até 213 bytes), máscara escolhida pela penalidade. Sem dependência.
 */

export type QrMatrix = boolean[][];

// Por versão (1..10), correção M: blocos [quantidade, bytes totais, bytes de dados], bytes de correção.
const BLOCKS_M: Array<{ groups: Array<[number, number, number]>; ecc: number }> = [
  { groups: [[1, 26, 16]], ecc: 10 },
  { groups: [[1, 44, 28]], ecc: 16 },
  { groups: [[1, 70, 44]], ecc: 26 },
  { groups: [[2, 50, 32]], ecc: 18 },
  { groups: [[2, 67, 43]], ecc: 24 },
  { groups: [[4, 43, 27]], ecc: 16 },
  { groups: [[4, 49, 31]], ecc: 18 },
  {
    groups: [
      [2, 60, 38],
      [2, 61, 39],
    ],
    ecc: 22,
  },
  {
    groups: [
      [3, 58, 36],
      [2, 59, 37],
    ],
    ecc: 22,
  },
  {
    groups: [
      [4, 69, 43],
      [1, 70, 44],
    ],
    ecc: 26,
  },
];
const ALIGN: number[][] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const dataBytes = (v: number) => BLOCKS_M[v - 1]!.groups.reduce((a, [n, , d]) => a + n * d, 0);
/** Maior texto (em bytes UTF-8) que cabe. */
export const QR_MAX_BYTES = dataBytes(10) - 3;

// ---- Reed-Solomon sobre GF(256), polinômio 0x11D
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
})();
const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!);

function rsGenerator(degree: number): number[] {
  let g = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(g.length + 1).fill(0);
    g.forEach((c, j) => {
      next[j] = next[j]! ^ c;
      next[j + 1] = next[j + 1]! ^ mul(c, EXP[i]!);
    });
    g = next;
  }
  return g;
}

function rsRemainder(data: number[], degree: number): number[] {
  const gen = rsGenerator(degree);
  const res = new Array<number>(degree).fill(0);
  for (const b of data) {
    const factor = b ^ res.shift()!;
    res.push(0);
    for (let i = 0; i < degree; i++) res[i] = res[i]! ^ mul(gen[i + 1]!, factor);
  }
  return res;
}

function utf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function codewords(bytes: number[], version: number): number[] {
  const bits: number[] = [];
  const put = (v: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  const cap = dataBytes(version) * 8;
  put(0, Math.min(4, cap - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < dataBytes(version); pad ^= 0xec ^ 0x11) data.push(pad);
  // blocos, correção e intercalação
  const { groups, ecc } = BLOCKS_M[version - 1]!;
  const blocks: Array<{ data: number[]; ecc: number[] }> = [];
  let at = 0;
  for (const [count, , d] of groups) {
    for (let i = 0; i < count; i++) {
      const part = data.slice(at, at + d);
      at += d;
      blocks.push({ data: part, ecc: rsRemainder(part, ecc) });
    }
  }
  const out: number[] = [];
  const maxData = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxData; i++)
    blocks.forEach((b) => i < b.data.length && out.push(b.data[i]!));
  for (let i = 0; i < ecc; i++) blocks.forEach((b) => out.push(b.ecc[i]!));
  return out;
}

class Grid {
  readonly n: number;
  readonly m: boolean[][];
  readonly fn: boolean[][];
  constructor(version: number) {
    this.n = version * 4 + 17;
    this.m = Array.from({ length: this.n }, () => new Array<boolean>(this.n).fill(false));
    this.fn = Array.from({ length: this.n }, () => new Array<boolean>(this.n).fill(false));
  }
  set(x: number, y: number, v: boolean, fn = true) {
    this.m[y]![x] = v;
    if (fn) this.fn[y]![x] = true;
  }
}

function finder(g: Grid, cx: number, cy: number) {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= g.n || y >= g.n) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      g.set(x, y, d !== 2 && d !== 4);
    }
  }
}

function bch(value: number, poly: number, bitsLen: number, shift: number): number {
  let r = value << shift;
  for (let i = bitsLen - 1; i >= shift; i--) if ((r >> i) & 1) r ^= poly << (i - shift);
  return (value << shift) | r;
}

function formatBits(g: Grid, mask: number) {
  const data = (0b00 << 3) | mask; // correção M = 00
  const bits = bch(data, 0x537, 15, 10) ^ 0x5412;
  const bit = (i: number) => ((bits >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) g.set(8, i, bit(i));
  g.set(8, 7, bit(6));
  g.set(8, 8, bit(7));
  g.set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) g.set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) g.set(g.n - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) g.set(8, g.n - 15 + i, bit(i));
  g.set(8, g.n - 8, true);
}

function functionPatterns(g: Grid, version: number) {
  for (let i = 0; i < g.n; i++) {
    g.set(6, i, i % 2 === 0);
    g.set(i, 6, i % 2 === 0);
  }
  finder(g, 3, 3);
  finder(g, g.n - 4, 3);
  finder(g, 3, g.n - 4);
  const pos = ALIGN[version - 1]!;
  pos.forEach((cy, iy) =>
    pos.forEach((cx, ix) => {
      const corner =
        (iy === 0 && (ix === 0 || ix === pos.length - 1)) || (iy === pos.length - 1 && ix === 0);
      if (corner) return;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++)
          g.set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }),
  );
  formatBits(g, 0);
  if (version >= 7) {
    const bits = bch(version, 0x1f25, 18, 12);
    for (let i = 0; i < 18; i++) {
      const v = ((bits >> i) & 1) === 1;
      const a = g.n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      g.set(a, b, v);
      g.set(b, a, v);
    }
  }
}

function place(g: Grid, words: number[]) {
  let i = 0;
  for (let right = g.n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < g.n; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const up = ((right + 1) & 2) === 0;
        const y = up ? g.n - 1 - vert : vert;
        if (!g.fn[y]![x] && i < words.length * 8) {
          g.m[y]![x] = ((words[i >> 3]! >> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
    }
  }
}

const MASKS: Array<(x: number, y: number) => boolean> = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0;
  const line = (get: (i: number) => boolean) => {
    let run = 1;
    for (let i = 1; i < n; i++) {
      if (get(i) === get(i - 1)) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    if (run >= 5) score += run - 2;
  };
  for (let a = 0; a < n; a++) {
    line((i) => m[a]![i]!);
    line((i) => m[i]![a]!);
  }
  for (let y = 0; y < n - 1; y++) {
    for (let x = 0; x < n - 1; x++) {
      const c = m[y]![x]!;
      if (c === m[y]![x + 1] && c === m[y + 1]![x] && c === m[y + 1]![x + 1]) score += 3;
    }
  }
  const pat = [true, false, true, true, true, false, true, false, false, false, false];
  const matches = (get: (i: number) => boolean, at: number, rev: boolean) =>
    pat.every((p, k) => get(at + k) === (rev ? pat[pat.length - 1 - k]! : p));
  for (let a = 0; a < n; a++) {
    for (let i = 0; i + 11 <= n; i++) {
      for (const rev of [false, true]) {
        if (matches((k) => m[a]![k]!, i, rev)) score += 40;
        if (matches((k) => m[k]![a]!, i, rev)) score += 40;
      }
    }
  }
  const dark = m.flat().filter(Boolean).length;
  score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  return score;
}

/** Matriz do QR (true = módulo escuro) ou null se o texto não cabe. */
export function qrMatrix(text: string): QrMatrix | null {
  const bytes = utf8(text);
  let version = 1;
  while (version <= 10 && bytes.length + 2 + (version < 10 ? 0 : 1) > dataBytes(version)) version++;
  if (version > 10) return null;
  const words = codewords(bytes, version);
  let best: boolean[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const g = new Grid(version);
    functionPatterns(g, version);
    place(g, words);
    for (let y = 0; y < g.n; y++) {
      for (let x = 0; x < g.n; x++)
        if (!g.fn[y]![x] && MASKS[mask]!(x, y)) g.m[y]![x] = !g.m[y]![x];
    }
    formatBits(g, mask);
    const s = penalty(g.m);
    if (s < bestScore) {
      bestScore = s;
      best = g.m;
    }
  }
  return best;
}
