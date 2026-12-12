/**
 * Conversões e formatos na borda (CLAUDE.md): o modelo guarda mm; a tela mostra e lê metros para
 * dimensões de fachada e mm para espessuras e afastamentos, sempre com vírgula decimal e unidade.
 */
import { parseDecimal } from './format';

const meters = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const integer = new Intl.NumberFormat('pt-BR');
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** `3600` → `3,6 m`. */
export const formatM = (mm: number) => `${meters.format(mm / 1000)} m`;

const level = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Cota ou altura em lista, sempre com duas casas (ao centímetro): `21000` → `21,00 m`. */
export const formatLevel = (mm: number) => `${level.format(mm / 1000)} m`;

/** Número de metros para o campo de edição, sem unidade: `3600` → `3,6`. */
export const mToField = (mm: number) => meters.format(mm / 1000).replace(/\./g, '');

/** Metros digitados (`3,6`) em mm, arredondado ao mm. `null` se vazio ou inválido. */
export function parseMToMm(text: string): number | null {
  const m = parseDecimal(text);
  return m === null ? null : Math.round(m * 1000);
}

/** Contagem com separador de milhar: `1150` → `1.150`. */
export const formatCount = (n: number) => integer.format(n);

const area = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const volume = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

/** `38.2` → `38,20 m²`. */
export const formatM2 = (m2: number) => `${area.format(m2)} m²`;

/** `1.2345` → `1,235 m³`. */
export const formatM3 = (m3: number) => `${volume.format(m3)} m³`;

/** Data e hora local curtas: `22/11/2026, 12:00`. */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

/** Plural simples: `1 fachada`, `4 fachadas`. */
export const plural = (n: number, one: string, many: string) =>
  `${formatCount(n)} ${n === 1 ? one : many}`;
