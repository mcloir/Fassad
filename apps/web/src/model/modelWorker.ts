/**
 * Worker de leitura de modelo 3D (ADR 0026): lê o OBJ e agrupa as superfícies fora da thread da tela.
 * Sem DOM e sem rede; devolve só a malha neutra e as superfícies. A tela encerra o worker para cancelar.
 */
import { groupSurfaces, weldVertices } from '@fassad/core';
import { isPlausibleSize, meshSize, readObj } from '@fassad/modelo3d';
import type { ModelRequest, ModelResponse } from './modelTypes';

function run({ bytes, unit, upAxis }: ModelRequest): ModelResponse {
  const read = readObj(bytes, { unit, upAxis });
  if (!read.ok) return read;
  const mesh = read.value;
  const grouped = groupSurfaces(mesh);
  if (!grouped.ok) return grouped;
  const set = grouped.value;
  const names = set.surfaces.map(
    (s) => mesh.groups[mesh.triangleGroup[s.triangles[0] ?? 0] ?? -1] ?? '',
  );
  const size = meshSize(mesh);
  return {
    ok: true,
    data: {
      mesh: { vertices: mesh.vertices, triangles: mesh.triangles },
      set,
      weld: weldVertices(mesh),
      names,
      size,
      plausible: isPlausibleSize(size),
    },
  };
}

self.addEventListener('message', (e: MessageEvent<ModelRequest>) => {
  self.postMessage(run(e.data));
});
