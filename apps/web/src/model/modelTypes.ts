/** Mensagens entre a tela e o worker de modelo 3D (ADR 0026). A malha fica só no worker. */
import type { ProjectionInput, Projection, SurfaceSet } from '@fassad/core';
import type { MeshSize, ObjUnit, UpAxis } from '@fassad/modelo3d';

export type ModelRequest =
  | { kind: 'load'; bytes: Uint8Array; unit: ObjUnit; upAxis: UpAxis }
  | { kind: 'project'; seq: number; input: ProjectionInput };

export interface ModelData {
  set: SurfaceSet;
  /** Nome do grupo da superfície (mesmo índice de `set.surfaces`), só para a lista; nunca persistir. */
  names: string[];
  size: MeshSize;
  plausible: boolean;
}

export type ProjectionResult = { ok: true; value: Projection } | { ok: false; error: string };

export type ModelResponse =
  | { kind: 'loaded'; ok: true; data: ModelData }
  | { kind: 'loaded'; ok: false; error: string }
  | { kind: 'projected'; seq: number; result: ProjectionResult };
