/**
 * Leitura e gravação de arquivos na borda do app. O texto lido é entrada não confiável: só o
 * tamanho é conferido aqui; o conteúdo é validado pelo `core` (ADR 0003).
 */
import { FILE_TOO_LARGE, MAX_FILE_CHARS } from '@fassad/core';

/** Lê o arquivo escolhido como texto, recusando antes o que passa do limite. */
export async function readChosenFile(file: File): Promise<{ text: string } | { error: string }> {
  if (file.size > MAX_FILE_CHARS) return { error: FILE_TOO_LARGE };
  try {
    const text = await file.text();
    if (text.length > MAX_FILE_CHARS) return { error: FILE_TOO_LARGE };
    return { text };
  } catch {
    return { error: 'Não foi possível ler o arquivo.' };
  }
}

/** Lê o arquivo escolhido como bytes (planilha XLSX ou CSV), recusando antes o que passa do limite. */
export async function readChosenBytes(
  file: File,
  maxBytes = MAX_FILE_CHARS,
  tooLarge = FILE_TOO_LARGE,
): Promise<{ bytes: Uint8Array } | { error: string }> {
  if (file.size > maxBytes) return { error: tooLarge };
  try {
    return { bytes: new Uint8Array(await file.arrayBuffer()) };
  } catch {
    return { error: 'Não foi possível ler o arquivo.' };
  }
}

/** Baixa um texto como arquivo JSON, com o nome neutro dado. */
export const downloadJson = (fileName: string, text: string) =>
  downloadFile(fileName, text, 'application/json');

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Baixa o conteúdo como arquivo, com o nome neutro dado. */
export function downloadFile(fileName: string, data: string | Uint8Array, type: string) {
  const part = typeof data === 'string' ? data : new Uint8Array(data);
  const url = URL.createObjectURL(new Blob([part], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
