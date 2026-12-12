/**
 * Quantitativo de tela (ADR 0008): união, célula a célula, da classe "camadas com tela", das zonas
 * de tela de projeto (DXF e faixas do perfil) e das áreas desenhadas do tipo tela, sem dupla
 * contagem e sem vãos; depois transpasse, perda e rolos. Os parâmetros vêm do perfil.
 */
import { facadeHeightMm, type Facade } from './model';
import type { Profile } from './profile';
import { sortedFloors } from './project';
import { columns, forEachCellInPolygons, KIND, rows, type Surface } from './surface';

const MM2_TO_M2 = 1e-6;
const round2 = (v: number) => Math.round(v * 100) / 100;

type Shape = Array<{ xMm: number; yMm: number }>;

/** Faixas horizontais de tela de projeto geradas das linhas de piso (suposição do ADR 0008). */
export function projectBands(f: Facade, profile: Profile): Shape[] {
  const { fundoVigaMm, topoVigaMm, eixoLajeMm } = profile.tela.faixas;
  const h = facadeHeightMm(f);
  const out: Shape[] = [];
  const band = (y0: number, y1: number) => {
    const lo = Math.max(0, y0);
    const hi = Math.min(h, y1);
    if (hi > lo) {
      out.push([
        { xMm: 0, yMm: lo },
        { xMm: f.larguraMm, yMm: lo },
        { xMm: f.larguraMm, yMm: hi },
        { xMm: 0, yMm: hi },
      ]);
    }
  };
  for (const p of sortedFloors(f).slice(1)) {
    if (eixoLajeMm !== null) band(p.cotaMm - eixoLajeMm / 2, p.cotaMm + eixoLajeMm / 2);
    if (fundoVigaMm !== null) band(p.cotaMm - fundoVigaMm, p.cotaMm);
    if (topoVigaMm !== null) band(p.cotaMm, p.cotaMm + topoVigaMm);
  }
  return out;
}

export interface MeshQuantity {
  /** Área líquida que cada fonte acrescenta às anteriores (m²); a soma é a líquida. */
  classificacaoM2: number;
  projetoM2: number;
  desenhadaM2: number;
  liquidaM2: number;
  /** Com transpasse e perda (m²). */
  brutaM2: number;
  /** Metros lineares de rolo (bruta ÷ largura) e rolos inteiros; null sem os parâmetros. */
  metrosLineares: number | null;
  rolos: number | null;
  /** Parâmetros do perfil que faltam para o cálculo completo. */
  faltando: string[];
}

/** Marca as células de uma fonte que ainda não estavam cobertas e devolve a área nova (mm²). */
function claim(s: Surface, covered: Uint8Array, cells: Iterable<number>): number {
  const nx = columns(s);
  let area = 0;
  for (const i of cells) {
    if (covered[i] || s.kind[i] === KIND.opening) continue;
    covered[i] = 1;
    const r = Math.floor(i / nx);
    const c = i - r * nx;
    area += (s.xs[c + 1]! - s.xs[c]!) * (s.ys[r + 1]! - s.ys[r]!);
  }
  return area;
}

function cellsIn(s: Surface, polys: Shape[]): number[] {
  const out: number[] = [];
  forEachCellInPolygons(s, polys, (i) => out.push(i));
  return out;
}

export function meshQuantity(f: Facade, s: Surface, profile: Profile): MeshQuantity {
  const covered = new Uint8Array(columns(s) * rows(s));
  const meshCells = (function* () {
    for (let i = 0; i < s.kind.length; i++) if (s.kind[i] === KIND.mesh) yield i;
  })();
  const classificacao = round2(claim(s, covered, meshCells) * MM2_TO_M2);
  const zones = [...f.zonasTela.map((z) => z.poligono), ...projectBands(f, profile)];
  const projeto = round2(claim(s, covered, cellsIn(s, zones)) * MM2_TO_M2);
  const drawn = f.areas.filter((a) => a.tipo === 'tela').map((a) => a.poligono);
  const desenhada = round2(claim(s, covered, cellsIn(s, drawn)) * MM2_TO_M2);
  const liquida = round2(classificacao + projeto + desenhada);
  return withFactors(liquida, { classificacao, projeto, desenhada }, profile);
}

function withFactors(
  liquida: number,
  src: { classificacao: number; projeto: number; desenhada: number },
  profile: Profile,
): MeshQuantity {
  const {
    larguraRoloMm: w,
    comprimentoRoloMm: len,
    afastamentoEntreTelasMm: lap,
    perdaPct,
  } = profile.tela;
  const faltando: string[] = [];
  if (w === null) faltando.push('largura do rolo');
  if (lap === null) faltando.push('transpasse (afastamento entre telas)');
  if (perdaPct === null) faltando.push('perda');
  if (len === null) faltando.push('comprimento do rolo');
  const overlap = w !== null && lap !== null && lap < w ? w / (w - lap) : 1;
  const bruta = round2(liquida * overlap * (1 + (perdaPct ?? 0) / 100));
  const metros = w !== null ? round2(bruta / (w / 1000)) : null;
  return {
    classificacaoM2: src.classificacao,
    projetoM2: src.projeto,
    desenhadaM2: src.desenhada,
    liquidaM2: liquida,
    brutaM2: bruta,
    metrosLineares: metros,
    // Rolo inteiro: o 1e-9 só absorve o erro de ponto flutuante de uma divisão exata.
    rolos: metros !== null && len !== null ? Math.ceil(metros / (len / 1000) - 1e-9) : null,
    faltando,
  };
}

/** Soma de fachadas: líquida e bruta somam; rolos pelo total (um rolo pode atender várias fachadas). */
export function sumMesh(list: readonly MeshQuantity[], profile: Profile): MeshQuantity {
  const add = (k: 'classificacaoM2' | 'projetoM2' | 'desenhadaM2') =>
    round2(list.reduce((a, q) => a + q[k], 0));
  const src = {
    classificacao: add('classificacaoM2'),
    projeto: add('projetoM2'),
    desenhada: add('desenhadaM2'),
  };
  return withFactors(round2(src.classificacao + src.projeto + src.desenhada), src, profile);
}
