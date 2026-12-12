/**
 * Quantitativos básicos da superfície de controle (PROMPT-APP §4.4, ADR 0006), por classe, pavimento
 * e fachada. Fonte única: toda tela soma daqui, então os números são iguais em todas. Áreas em m²,
 * volumes em m³ (conversão de mm no fim). Tela de projeto, transpasse, perda e rolos ficam para a
 * Fase 5; aqui a tela é só a "por espessura", sem transpasse nem perda.
 */
import type { Facade, Floor, Project } from './model';
import { columns, KIND, rows, type Surface } from './surface';

const MM2_TO_M2 = 1e-6;
const MM3_TO_M3 = 1e-9;

export interface Bucket {
  /** Área por classe (m²): corte, camada única, camadas com tela, fora do admissível. */
  cutM2: number;
  singleM2: number;
  meshM2: number;
  outM2: number;
  /** Superfície sem dado (lacuna de medida, borda sem arame, trecho fora de pavimento). */
  noDataM2: number;
  /** Vãos: fora da área revestível. */
  openingM2: number;
  /** Área revestível: tudo menos os vãos = soma das classes + sem dado. */
  coatableM2: number;
  /** Argamassa (m³): camada única; cheia e final onde há duas camadas. */
  singleMortarM3: number;
  fillMortarM3: number;
  finalMortarM3: number;
  mortarM3: number;
  /** Volume a remover na base nos trechos de corte, até a espessura mínima de uma camada (m³). */
  cutVolumeM3: number;
  /** Tela por espessura (m²): área com camadas com tela, sem transpasse nem perda. */
  meshByThicknessM2: number;
  /** Área (m²) em camadas com tela cuja cheia não cabe no mínimo e máximo de uma camada. */
  infeasibleM2: number;
}

export interface FacadeQuantities extends Bucket {
  facadeId: string;
  floors: Array<{ floor: Floor } & Bucket>;
  wireCount: number;
  /** Comprimento total de arame (m): cada arame vai da base ao topo da fachada. */
  wireLengthM: number;
  /** Passo da malha usado, em mm (maior que o do perfil quando o teto de células obrigou). */
  resolutionMm: number;
}

type Acc = Record<keyof Bucket, number>;
const emptyAcc = (): Acc => ({
  cutM2: 0,
  singleM2: 0,
  meshM2: 0,
  outM2: 0,
  noDataM2: 0,
  openingM2: 0,
  coatableM2: 0,
  singleMortarM3: 0,
  fillMortarM3: 0,
  finalMortarM3: 0,
  mortarM3: 0,
  cutVolumeM3: 0,
  meshByThicknessM2: 0,
  infeasibleM2: 0,
});

function addCell(a: Acc, kind: number, area: number, t: number, s: Surface) {
  const { minLayerMm, maxLayerMm, finalTargetMm } = s.layers;
  if (kind === KIND.opening) {
    a.openingM2 += area;
    return;
  }
  a.coatableM2 += area;
  if (kind === KIND.noData) a.noDataM2 += area;
  else if (kind === KIND.cut) {
    a.cutM2 += area;
    a.cutVolumeM3 += (minLayerMm - t) * area;
  } else if (kind === KIND.single) {
    a.singleM2 += area;
    a.singleMortarM3 += t * area;
  } else if (kind === KIND.mesh) {
    a.meshM2 += area;
    a.meshByThicknessM2 += area;
    const fill = t - finalTargetMm;
    a.fillMortarM3 += fill * area;
    a.finalMortarM3 += finalTargetMm * area;
    if (fill < minLayerMm || fill > maxLayerMm) a.infeasibleM2 += area;
  } else a.outM2 += area;
}

/**
 * Converte o acumulador (mm², mm³) para m² e m³, arredondados (área ao centésimo, volume ao litro),
 * e fecha os totais SOMANDO os valores arredondados. Assim o que a tela mostra sempre fecha: as
 * classes somam a área revestível, as camadas somam a argamassa, e cada nível soma o de baixo.
 */
function finish(a: Acc): Bucket {
  const m2 = (v: number) => Math.round(v * MM2_TO_M2 * 100) / 100;
  const m3 = (v: number) => Math.round(v * MM3_TO_M3 * 1000) / 1000;
  const single = m3(a.singleMortarM3);
  const fill = m3(a.fillMortarM3);
  const final = m3(a.finalMortarM3);
  const [cut, singleA, mesh, out, noData] = [
    a.cutM2,
    a.singleM2,
    a.meshM2,
    a.outM2,
    a.noDataM2,
  ].map(m2);
  return {
    cutM2: cut!,
    singleM2: singleA!,
    meshM2: mesh!,
    outM2: out!,
    noDataM2: noData!,
    openingM2: m2(a.openingM2),
    coatableM2: Math.round((cut! + singleA! + mesh! + out! + noData!) * 100) / 100,
    singleMortarM3: single,
    fillMortarM3: fill,
    finalMortarM3: final,
    mortarM3: Math.round((single + fill + final) * 1000) / 1000,
    cutVolumeM3: m3(a.cutVolumeM3),
    meshByThicknessM2: mesh!,
    infeasibleM2: m2(a.infeasibleM2),
  };
}

/** Quantitativos de uma fachada a partir da sua superfície (uma passada pelas células). */
export function facadeQuantities(f: Facade, s: Surface): FacadeQuantities {
  const outside = emptyAcc();
  const perFloor = s.floors.map(emptyAcc);
  const nx = columns(s);
  for (let r = 0; r < rows(s); r++) {
    const h = s.ys[r + 1]! - s.ys[r]!;
    const own = s.rowFloor[r]! >= 0 ? perFloor[s.rowFloor[r]!]! : outside;
    for (let c = 0; c < nx; c++) {
      const i = r * nx + c;
      addCell(own, s.kind[i]!, (s.xs[c + 1]! - s.xs[c]!) * h, s.t[i]!, s);
    }
  }
  const floors = s.floors.map((floor, k) => ({ floor, ...finish(perFloor[k]!) }));
  // A fachada é a soma dos pavimentos e do trecho fora de pavimento (já arredondados).
  return {
    ...sumBuckets([...floors, finish(outside)]),
    facadeId: f.id,
    floors,
    wireCount: f.arames.length,
    wireLengthM: (f.arames.length * s.heightMm) / 1000,
    resolutionMm: s.effectiveResolutionMm,
  };
}

/** Soma de baldes: o total do projeto sai da soma das fachadas. */
export function sumBuckets(list: readonly Bucket[]): Bucket {
  const out = finish(emptyAcc());
  for (const b of list) for (const k of Object.keys(out) as Array<keyof Bucket>) out[k] += b[k];
  return out;
}

export function projectQuantities(
  project: Project,
  surfaceOf: (f: Facade) => Surface,
): { facades: FacadeQuantities[]; total: Bucket; wireCount: number; wireLengthM: number } {
  const facades = project.fachadas.map((f) => facadeQuantities(f, surfaceOf(f)));
  return {
    facades,
    total: sumBuckets(facades),
    wireCount: facades.reduce((n, q) => n + q.wireCount, 0),
    wireLengthM: facades.reduce((n, q) => n + q.wireLengthM, 0),
  };
}
