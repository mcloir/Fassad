/**
 * Adaptador de modelo 3D (ADR 0026): bytes de um OBJ → malha triangulada neutra em mm, Z para cima.
 * TypeScript puro: sem DOM, sem arquivo, sem rede.
 */
export {
  readObj,
  cleanName,
  UNIT_MM,
  type Mesh,
  type ObjOptions,
  type ObjUnit,
  type UpAxis,
} from './obj';
export { meshSize, isPlausibleSize, PLAUSIBLE_MAX_DIMENSION_MM, type MeshSize } from './size';
export { MAX_OBJ_BYTES, FILE_TOO_LARGE_OBJ } from './limits';
