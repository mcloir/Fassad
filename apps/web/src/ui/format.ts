const mm = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Medida em milímetros no padrão pt-BR, com unidade: `12,5 mm`. */
export function formatMm(value: number): string {
  return `${mm.format(value)} mm`;
}

const oneDecimal = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Medida em mm com uma casa fixa: `12` → `12,0 mm`. */
export function formatMmOne(value: number): string {
  return `${oneDecimal.format(value)} mm`;
}

/** Número para campo de edição, com vírgula e sem unidade: `12.5` → `12,5`. */
export function decimalToField(value: number): string {
  return String(value).replace('.', ',');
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
