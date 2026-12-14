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

/** Número com uma casa fixa e vírgula, sem unidade: `12` → `12,0`. */
export const formatNumberOne = (value: number): string => oneDecimal.format(value);

/** Valor com sinal explícito (− ou +), uma casa, com ou sem a unidade: `-5` → `−5,0 mm`. */
export function formatSignedMm(value: number, units = true): string {
  const sign = value < 0 ? '−' : value > 0 ? '+' : '';
  const text = oneDecimal.format(Math.abs(value));
  return `${sign}${text}${units ? ' mm' : ''}`;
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
