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

const noDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** Número com uma casa fixa e vírgula, sem unidade: `12` → `12,0`; com `digits = 0`, inteiro: `12`. */
export const formatNumberOne = (value: number, digits: 0 | 1 = 1): string =>
  (digits === 0 ? noDecimal : oneDecimal).format(value);

/** Valor com sinal explícito (− ou +), com ou sem a unidade: `-5` → `−5,0 mm`. O sinal vem do valor já arredondado. */
export function formatSignedMm(value: number, units = true, digits: 0 | 1 = 1): string {
  const shown = digits === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  const sign = shown < 0 ? '−' : shown > 0 ? '+' : '';
  return `${sign}${formatNumberOne(Math.abs(shown), digits)}${units ? ' mm' : ''}`;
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
