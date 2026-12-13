/**
 * Escritor de DXF ASCII 2D (Fase 8, ADR 0011): LWPOLYLINE por camada, em mm, versão AC1015. Só o
 * que o `core` desenha (contorno, pisos, arames, vãos, juntas, zonas e áreas); nenhum texto do
 * projeto entra no arquivo (os nomes de camada vêm de constantes). Camadas com cor fixa e tabela
 * de camadas para o CAD abrir sem reclamar.
 */
import { strToU8 } from 'fflate';
import { DXF_LAYERS, localIsoDate, type DrawPath } from '@fassad/core';

type Pair = [number, string | number];

/** Cor ACI por camada (1 vermelho, 3 verde, 5 azul, 6 magenta, 8 cinza, 30 laranja). */
const COLOR: Record<string, number> = {
  [DXF_LAYERS.contorno]: 7,
  [DXF_LAYERS.pavimentos]: 8,
  [DXF_LAYERS.arames]: 5,
  [DXF_LAYERS.vaos]: 6,
  [DXF_LAYERS.juntas]: 8,
  [DXF_LAYERS.corte]: 1,
  [DXF_LAYERS.cheia]: 3,
  [DXF_LAYERS.tela]: 30,
  [DXF_LAYERS.telaProjeto]: 4,
};

const num = (v: number) => (Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : '0');

/** Só camadas conhecidas: nome fora da lista não é escrito (nunca texto livre no arquivo). */
const known = (layer: string) => Object.hasOwn(COLOR, layer);

function layerTable(layers: string[]): Pair[] {
  const out: Pair[] = [
    [0, 'SECTION'],
    [2, 'TABLES'],
    [0, 'TABLE'],
    [2, 'LAYER'],
    [70, layers.length],
  ];
  for (const l of layers) {
    out.push([0, 'LAYER'], [2, l], [70, 0], [62, COLOR[l]!], [6, 'CONTINUOUS']);
  }
  out.push([0, 'ENDTAB'], [0, 'ENDSEC']);
  return out;
}

/** Bytes do DXF de um conjunto de caminhos (fechados viram polilinha fechada, abertos, polilinha aberta). */
export function writeDxf(paths: readonly DrawPath[]): Uint8Array {
  const valid = paths.filter((p) => known(p.layer) && p.points.length >= 2);
  const layers = [...new Set(valid.map((p) => p.layer))].sort();
  const pairs: Pair[] = [
    [0, 'SECTION'],
    [2, 'HEADER'],
    [9, '$ACADVER'],
    [1, 'AC1015'],
    [9, '$INSUNITS'],
    [70, 4],
    [0, 'ENDSEC'],
    ...layerTable(layers),
    [0, 'SECTION'],
    [2, 'ENTITIES'],
  ];
  for (const p of valid) {
    pairs.push(
      [0, 'LWPOLYLINE'],
      [100, 'AcDbEntity'],
      [8, p.layer],
      [100, 'AcDbPolyline'],
      [90, p.points.length],
      [70, p.closed ? 1 : 0],
    );
    for (const pt of p.points) pairs.push([10, num(pt.x)], [20, num(pt.y)]);
  }
  pairs.push([0, 'ENDSEC'], [0, 'EOF']);
  return strToU8(pairs.map(([c, v]) => `${c}\n${v}`).join('\n') + '\n');
}

export const dxfFileName = (now: Date) => `fassad-desenho-${localIsoDate(now)}.dxf`;
