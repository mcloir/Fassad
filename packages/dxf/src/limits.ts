/**
 * Limites de leitura de DXF (ADR 0007). O arquivo é entrada não confiável: tudo é conferido antes de
 * alocar, a leitura é linear e para no primeiro limite, e as mensagens nunca repetem o conteúdo.
 */
import type { ReadResult } from '@fassad/core';

/**
 * Teto de tamanho do arquivo DXF. Desenhos de obra passam fácil de 20 MB, então não vale o limite geral;
 * o que protege a leitura são os limites de entidades, vértices e camadas. Este teto só evita estourar
 * o limite de texto do navegador (~512 MB).
 */
export const MAX_DXF_BYTES = 256 * 1024 * 1024;
export const FILE_TOO_LARGE_DXF = `O arquivo DXF passa de ${MAX_DXF_BYTES / 1024 / 1024} MB.`;
export const MAX_ENTITIES = 200_000;
export const MAX_VERTICES = 500_000;
export const MAX_LAYERS = 500;
export const MAX_LAYER_CHARS = 64;
/** Coordenada máxima do desenho, em unidades de desenho (barra lixo; depois da escala vale o teto do modelo). */
export const MAX_COORD = 1e9;

export const fail = <T>(error: string): ReadResult<T> => ({ ok: false, error });

export const NOT_TEXT_DXF =
  'O arquivo não é um DXF em texto. Salve o desenho como DXF ASCII (não binário) e tente de novo.';
export const IS_DWG =
  'DWG não é lido. Converta o desenho para DXF (ASCII) com o ODA File Converter ou o LibreDWG e importe o DXF.';
export const TOO_MANY =
  'O desenho passa dos limites (200.000 entidades, 500.000 vértices ou 500 camadas). Exporte só a elevação da fachada.';
export const BAD_NUMBER = 'O desenho tem uma coordenada inválida ou fora de faixa.';
export const BAD_STRUCTURE = 'O DXF está mal formado.';
