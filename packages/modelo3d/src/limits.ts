/**
 * Limites de leitura de modelo 3D em OBJ (ADR 0026). O arquivo é entrada não confiável: tudo é conferido
 * antes de alocar, a leitura é linear e para no primeiro limite, e as mensagens nunca repetem o conteúdo.
 * Os valores são tetos de sanidade, não parâmetros técnicos nem normativos.
 */
import type { ReadResult } from '@fassad/core';

export const MAX_OBJ_BYTES = 64 * 1024 * 1024;
export const MAX_LINES = 2_000_000;
export const MAX_LINE_BYTES = 4096;
export const MAX_VERTICES = 500_000;
export const MAX_FACES = 500_000;
export const MAX_FACE_VERTICES = 256;
/** Triângulos depois da triangulação em leque; conferido antes de alocar. */
export const MAX_TRIANGLES = 1_000_000;
export const MAX_GROUPS = 2_000;
export const MAX_NAME_CHARS = 64;
/** Teto do modelo (CLAUDE.md, ADR 0005): coordenada em mm depois da escala. */
export const MAX_COORD_MM = 1_000_000;

export const fail = <T>(error: string): ReadResult<T> => ({ ok: false, error });

export const FILE_TOO_LARGE_OBJ = `O arquivo OBJ passa de ${MAX_OBJ_BYTES / 1024 / 1024} MB.`;
export const NOT_TEXT_OBJ =
  'O arquivo não é um OBJ em texto. Exporte o modelo como OBJ (texto, não binário) e tente de novo.';
export const BAD_UNIT = 'Escolha a unidade do modelo (mm, cm, m ou polegada).';
export const BAD_AXIS = 'Escolha o eixo vertical do modelo (Y ou Z).';
export const TOO_MANY_OBJ =
  'O modelo passa dos limites (500.000 vértices, 500.000 faces ou 1.000.000 de triângulos). Exporte só a fachada.';
export const BAD_NUMBER_OBJ = 'O modelo tem uma coordenada inválida ou fora de faixa.';
export const BAD_INDEX = 'O modelo tem uma face com índice de vértice inválido.';
export const BAD_STRUCTURE_OBJ = 'O OBJ está mal formado.';
export const NO_FACES = 'O modelo não tem nenhuma face reconhecida.';
