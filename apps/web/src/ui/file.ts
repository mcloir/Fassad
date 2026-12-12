/**
 * Leitura e gravação de arquivos na borda do app. O texto lido é entrada não confiável: só o
 * tamanho é conferido aqui; o conteúdo é validado pelo `core` (ADR 0003).
 */
import { MAX_FILE_CHARS } from '@fassad/core';

/** Lê o arquivo escolhido como texto, recusando antes o que passa do limite. */
export async function readChosenFile(file: File): Promise<{ text: string } | { error: string }> {
  if (file.size > MAX_FILE_CHARS) return { error: 'O arquivo passa de 20 MB.' };
  try {
    const text = await file.text();
    if (text.length > MAX_FILE_CHARS) return { error: 'O arquivo passa de 20 MB.' };
    return { text };
  } catch {
    return { error: 'Não foi possível ler o arquivo.' };
  }
}

/** Baixa um texto como arquivo JSON, com o nome neutro dado. */
export function downloadJson(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
