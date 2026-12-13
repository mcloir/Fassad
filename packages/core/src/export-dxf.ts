/** Geometria do desenho da fachada para o DXF (ADR 0011): camadas fixas e caminhos em mm. */
import type { Facade } from './model';
import { sortedFloors, sortedWires } from './project';

export const DXF_LAYERS = {
  contorno: 'FASSAD-CONTORNO',
  pavimentos: 'FASSAD-PAVIMENTOS',
  arames: 'FASSAD-ARAMES',
  vaos: 'FASSAD-VAOS',
  juntas: 'FASSAD-JUNTAS',
  corte: 'FASSAD-AREA-CORTE',
  cheia: 'FASSAD-AREA-CHEIA',
  tela: 'FASSAD-AREA-TELA',
  telaProjeto: 'FASSAD-TELA-PROJETO',
} as const;

export interface DrawPoint {
  x: number;
  y: number;
}
export interface DrawPath {
  layer: string;
  closed: boolean;
  points: DrawPoint[];
}

const AREA_LAYER = {
  corte: DXF_LAYERS.corte,
  cheia: DXF_LAYERS.cheia,
  tela: DXF_LAYERS.tela,
} as const;

/**
 * Desenho de uma fachada em mm (x ao longo da largura, y na cota): contorno, linhas de piso, arames
 * (da base ao topo), vãos, juntas, zonas de tela do projeto e áreas desenhadas, em camadas nomeadas.
 */
export function facadeDrawing(f: Facade): DrawPath[] {
  const top = f.pavimentos.reduce((m, p) => Math.max(m, p.cotaMm + p.alturaMm), 0);
  const seg = (layer: string, x1: number, y1: number, x2: number, y2: number): DrawPath => ({
    layer,
    closed: false,
    points: [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ],
  });
  const poly = (layer: string, pts: readonly { xMm: number; yMm: number }[]): DrawPath => ({
    layer,
    closed: true,
    points: pts.map((p) => ({ x: p.xMm, y: p.yMm })),
  });
  const out: DrawPath[] = [
    {
      layer: DXF_LAYERS.contorno,
      closed: true,
      points: [
        { x: 0, y: 0 },
        { x: f.larguraMm, y: 0 },
        { x: f.larguraMm, y: top },
        { x: 0, y: top },
      ],
    },
  ];
  for (const p of sortedFloors(f))
    out.push(seg(DXF_LAYERS.pavimentos, 0, p.cotaMm, f.larguraMm, p.cotaMm));
  for (const w of sortedWires(f)) out.push(seg(DXF_LAYERS.arames, w.xMm, 0, w.xMm, top));
  for (const x of f.juntasVerticaisMm) out.push(seg(DXF_LAYERS.juntas, x, 0, x, top));
  for (const v of f.vaos) out.push(poly(DXF_LAYERS.vaos, v.poligono));
  for (const z of f.zonasTela) out.push(poly(DXF_LAYERS.telaProjeto, z.poligono));
  for (const a of f.areas) out.push(poly(AREA_LAYER[a.tipo], a.poligono));
  return out;
}
