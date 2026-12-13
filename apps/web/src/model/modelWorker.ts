/**
 * Worker de modelo 3D (ADR 0026): lê o OBJ, agrupa as superfícies e projeta as escolhidas, tudo fora da
 * thread da tela. Sem DOM e sem rede. A malha e a soldagem ficam aqui; a tela só recebe a lista de
 * superfícies e o desenho projetado. A tela encerra o worker para cancelar.
 */
import { groupSurfaces, projectSurfaces, weldVertices, type SurfaceSet } from '@fassad/core';
import { isPlausibleSize, meshSize, readObj, type Mesh } from '@fassad/modelo3d';
import type { ModelRequest, ModelResponse } from './modelTypes';

let loaded: { mesh: Mesh; set: SurfaceSet; weld: Uint32Array } | null = null;

function load(req: Extract<ModelRequest, { kind: 'load' }>): ModelResponse {
  loaded = null;
  const read = readObj(req.bytes, { unit: req.unit, upAxis: req.upAxis });
  if (!read.ok) return { kind: 'loaded', ...read };
  const mesh = read.value;
  const grouped = groupSurfaces(mesh);
  if (!grouped.ok) return { kind: 'loaded', ...grouped };
  const set = grouped.value;
  loaded = { mesh, set, weld: weldVertices(mesh) };
  const names = set.surfaces.map(
    (s) => mesh.groups[mesh.triangleGroup[s.triangles[0] ?? 0] ?? -1] ?? '',
  );
  const size = meshSize(mesh);
  // `set` vai inteiro para a tela (listas de triângulos incluídas); a malha e a soldagem não.
  return { kind: 'loaded', ok: true, data: { set, names, size, plausible: isPlausibleSize(size) } };
}

function project(req: Extract<ModelRequest, { kind: 'project' }>): ModelResponse {
  if (!loaded) {
    return {
      kind: 'projected',
      seq: req.seq,
      result: { ok: false, error: 'Modelo não carregado.' },
    };
  }
  const result = projectSurfaces(loaded.mesh, loaded.set, req.input, loaded.weld);
  return { kind: 'projected', seq: req.seq, result };
}

self.addEventListener('message', (e: MessageEvent<ModelRequest>) => {
  self.postMessage(e.data.kind === 'load' ? load(e.data) : project(e.data));
});
