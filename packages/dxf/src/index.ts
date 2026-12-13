/**
 * Adaptador de DXF (ADR 0007): bytes de um DXF ASCII 2D → formas neutras por camada para o `core`.
 * TypeScript puro: sem DOM, sem arquivo, sem rede.
 */
export { readDxf, cleanLayerName } from './read';
export { MAX_DXF_BYTES, FILE_TOO_LARGE_DXF } from './limits';
export { sampleDxf, SAMPLE_LAYERS, SAMPLE_OFFSET } from './samples';
export { writeDxf, dxfFileName } from './write';
