/**
 * Adaptador de DXF (ADR 0007): bytes de um DXF ASCII 2D → formas neutras por camada para o `core`.
 * TypeScript puro: sem DOM, sem arquivo, sem rede.
 */
export { readDxf, cleanLayerName } from './read';
export { sampleDxf, SAMPLE_LAYERS, SAMPLE_OFFSET } from './samples';
export { writeDxf, dxfFileName } from './write';
