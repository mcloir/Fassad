/** Mensagens entre a tela e o worker de leitura de modelo 3D (ADR 0026). */
import type { SurfaceSet } from '@fassad/core';
import type { MeshSize, ObjUnit, UpAxis } from '@fassad/modelo3d';

export interface ModelRequest {
  bytes: Uint8Array;
  unit: ObjUnit;
  upAxis: UpAxis;
}

export interface ModelData {
  mesh: { vertices: Float64Array; triangles: Uint32Array };
  set: SurfaceSet;
  /** Soldagem de vértices calculada no worker (evita refazê-la na thread da tela). */
  weld: Uint32Array;
  /** Nome do grupo da superfície (mesmo índice de `set.surfaces`), só para a lista; nunca persistir. */
  names: string[];
  size: MeshSize;
  plausible: boolean;
}

export type ModelResponse = { ok: true; data: ModelData } | { ok: false; error: string };
