const mm = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Medida em milímetros no padrão pt-BR, com unidade: `12,5 mm`. */
export function formatMm(value: number): string {
  return `${mm.format(value)} mm`;
}

/**
 * Lê um número digitado em pt-BR (`12,5`) ou com ponto (`12.5`). Devolve `null` se o texto estiver
 * vazio ou não for um número finito.
 */
export function parseDecimal(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}
