/**
 * Dados das exportações (Fase 8, ADR 0011): tabelas de pontos e de quantitativos e a geometria do
 * desenho para o DXF. Puro: os adaptadores só gravam. Nomes de arquivo são neutros (sem nome de
 * projeto, obra ou fachada); o texto livre vai só dentro do arquivo, e a neutralização de fórmulas
 * é do escritor de CSV e XLSX.
 */
import type { Facade, Project } from './model';
import type { LayerParams } from './layers';
import { sortedFloors, sortedWires } from './project';
import type { Bucket, FacadeQuantities } from './quantities';
import type { MeshQuantity } from './mesh';
import { BASE_LABEL } from './survey';
import { formatSurveyDate, localIsoDate, type Cell } from './survey-values';

export const POINTS_HEADER = [
  'Fachada',
  'Pavimento',
  'Arame',
  'Posição do arame (mm)',
  'Base',
  'Medida (mm)',
  'Data (dd/mm/aaaa)',
  'Observação',
] as const;

/** Pontos medidos de cada fachada (por id, sem cabeçalho), na ordem arame, pavimento, base. */
export function pointsByFacade(project: Pick<Project, 'fachadas'>): Map<string, Cell[][]> {
  const out = new Map<string, Cell[][]>();
  for (const f of project.fachadas) {
    const floors = new Map(sortedFloors(f).map((p, i) => [p.id, { p, i }] as const));
    const wires = new Map(sortedWires(f).map((w, i) => [w.id, { w, i }] as const));
    const pts = f.pontos
      .filter((pt) => floors.has(pt.pavimentoId) && wires.has(pt.arameId) && pt.medidaMm !== null)
      .sort(
        (a, b) =>
          wires.get(a.arameId)!.i - wires.get(b.arameId)!.i ||
          floors.get(a.pavimentoId)!.i - floors.get(b.pavimentoId)!.i ||
          a.base.localeCompare(b.base),
      );
    out.set(
      f.id,
      pts.map((pt): Cell[] => {
        const w = wires.get(pt.arameId)!.w;
        return [
          f.nome,
          floors.get(pt.pavimentoId)!.p.nome,
          w.rotulo,
          w.xMm,
          BASE_LABEL[pt.base],
          pt.medidaMm,
          pt.data ? formatSurveyDate(pt.data) : '',
          pt.observacao,
        ];
      }),
    );
  }
  return out;
}

/** Todos os pontos medidos do projeto, um por linha, na ordem das fachadas. */
export function pointsTable(project: Pick<Project, 'fachadas'>): Cell[][] {
  return [[...POINTS_HEADER], ...[...pointsByFacade(project).values()].flat()];
}

export const QUANTITIES_HEADER = [
  'Fachada',
  'Corte (m²)',
  'Camada única (m²)',
  'Camadas com tela (m²)',
  'Fora do admissível (m²)',
  'Sem dado (m²)',
  'Vãos (m²)',
  'Área revestível (m²)',
  'Argamassa (m³)',
  'Volume de corte (m³)',
  'Tela líquida (m²)',
  'Tela bruta (m²)',
  'Rolos de tela',
  'Taliscas',
] as const;

const r = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

const bucketCells = (b: Bucket): Cell[] => [
  r(b.cutM2, 2),
  r(b.singleM2, 2),
  r(b.meshM2, 2),
  r(b.outM2, 2),
  r(b.noDataM2, 2),
  r(b.openingM2, 2),
  r(b.coatableM2, 2),
  r(b.mortarM3, 3),
  r(b.cutVolumeM3, 3),
];

/** Uma linha por fachada e a linha de total; tela líquida e bruta vêm do quantitativo de tela. */
export function quantitiesTable(
  facades: readonly Pick<Facade, 'id' | 'nome'>[],
  list: readonly FacadeQuantities[],
  meshes: ReadonlyMap<string, MeshQuantity>,
  total: { bucket: Bucket; mesh: MeshQuantity },
  taliscas: ReadonlyMap<string, number> = new Map(),
): Cell[][] {
  const rows: Cell[][] = [[...QUANTITIES_HEADER]];
  for (const q of list) {
    const m = meshes.get(q.facadeId);
    const name = facades.find((f) => f.id === q.facadeId)?.nome ?? '';
    rows.push([
      name,
      ...bucketCells(q),
      m ? r(m.liquidaM2, 2) : null,
      m ? r(m.brutaM2, 2) : null,
      m?.rolos ?? null,
    ]);
  }
  rows.push([
    'Total',
    ...bucketCells(total.bucket),
    r(total.mesh.liquidaM2, 2),
    r(total.mesh.brutaM2, 2),
    total.mesh.rolos,
    taliscas.size > 0 ? [...taliscas.values()].reduce((a, b) => a + b, 0) : null,
  ]);
  return rows;
}

/** Nome neutro do relatório PDF. */
export const reportFileName = (now: Date) => `fassad-relatorio-${localIsoDate(now)}.pdf`;

export const exportTableName = (kind: 'pontos' | 'quantitativos', ext: 'csv' | 'xlsx', now: Date) =>
  `fassad-${kind}-${localIsoDate(now)}.${ext}`;

// ---------------------------------------------------------------- geometria para o DXF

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

const mmText = (v: number) => `${String(Math.round(v * 100) / 100).replace('.', ',')} mm`;

/** Parâmetros de espessura usados no cálculo (do perfil do projeto), em linhas de texto para o relatório. */
export function reportParameters(layers: LayerParams, resolutionMm: number): string[] {
  return [
    `Espessura mínima de uma camada: ${mmText(layers.minLayerMm)}`,
    `Espessura máxima de uma camada: ${mmText(layers.maxLayerMm)}`,
    `Espessura total máxima: ${mmText(layers.maxTotalMm)}`,
    `Alvo da camada final (com tela): ${mmText(layers.finalTargetMm)}`,
    `Passo da malha de cálculo: ${mmText(resolutionMm)}`,
  ];
}
