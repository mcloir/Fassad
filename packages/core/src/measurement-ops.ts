/**
 * Edição dos pontos de medição de uma fachada (ADR 0021): adicionar, renomear, mudar a cota e remover.
 * Puro: devolve cópias. Nada é apagado em silêncio: a tela mostra `measuredCount` e pede confirmação
 * antes de `setPointHeight` e `removeMeasurementPoint` quando houver medidas.
 */
import { isLegacy, LEGACY_STRUCTURE_ID, MAX_MEASUREMENT_POINTS } from './measurement-points';
import { LIMITS, type Facade, type MeasurementPoint } from './model';
import { MAX_COORD_MM } from './units';

export type PointEdit = { ok: true; facade: Facade } | { ok: false; error: string };

const fail = (error: string): PointEdit => ({ ok: false, error });

function nameError(f: Facade, nome: string, exceptId?: string): string | null {
  const t = nome.trim();
  if (t === '') return 'Dê um nome ao ponto de medição.';
  if (t.length > LIMITS.nomePonto) return `O nome passa de ${LIMITS.nomePonto} caracteres.`;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F-\u009F‪-‮⁦-⁩]/.test(t)) {
    return 'O nome tem caracteres que não podem ser usados.';
  }
  if (f.pontosMedicao.some((p) => p.id !== exceptId && p.nome === t)) {
    return 'Já existe um ponto de medição com esse nome.';
  }
  return null;
}

function heightError(f: Facade, alturaMm: number, exceptId?: string): string | null {
  if (!Number.isFinite(alturaMm) || alturaMm <= 0) return 'A cota precisa ser maior que zero.';
  if (alturaMm > MAX_COORD_MM) return 'A cota está acima do limite aceito.';
  if (f.pontosMedicao.some((p) => p.id !== exceptId && p.alturaMm === alturaMm)) {
    return 'Já existe um ponto de medição nessa cota.';
  }
  return null;
}

/** Quantas medidas já gravadas há no ponto (para a confirmação antes de mudar a cota ou remover). */
export const measuredCount = (f: Pick<Facade, 'pontos'>, pointId: string): number =>
  f.pontos.filter((p) => p.base === pointId && p.medidaMm !== null).length;

export function addMeasurementPoint(
  f: Facade,
  input: { id: string; nome: string; alturaMm: number },
): PointEdit {
  if (isLegacy(f.pontosMedicao))
    return fail('Defina as cotas do projeto antigo antes de acrescentar pontos.');
  if (f.pontosMedicao.length >= MAX_MEASUREMENT_POINTS) {
    return fail(`Uma fachada tem no máximo ${MAX_MEASUREMENT_POINTS} pontos de medição.`);
  }
  const error = nameError(f, input.nome) ?? heightError(f, input.alturaMm);
  if (error) return fail(error);
  const point: MeasurementPoint = {
    id: input.id,
    nome: input.nome.trim(),
    alturaMm: input.alturaMm,
  };
  return { ok: true, facade: { ...f, pontosMedicao: [...f.pontosMedicao, point] } };
}

export function renameMeasurementPoint(f: Facade, id: string, nome: string): PointEdit {
  if (!f.pontosMedicao.some((p) => p.id === id)) return fail('O ponto de medição não existe.');
  const error = nameError(f, nome, id);
  if (error) return fail(error);
  const pontosMedicao = f.pontosMedicao.map((p) => (p.id === id ? { ...p, nome: nome.trim() } : p));
  return { ok: true, facade: { ...f, pontosMedicao } };
}

/** Muda a cota (mm acima do piso). As medidas do ponto continuam; só a posição no mapa muda. */
export function setPointHeight(f: Facade, id: string, alturaMm: number): PointEdit {
  const point = f.pontosMedicao.find((p) => p.id === id);
  if (!point) return fail('O ponto de medição não existe.');
  if (point.alturaMm === null) return fail('Defina as cotas do projeto antigo primeiro.');
  const error = heightError(f, alturaMm, id);
  if (error) return fail(error);
  const pontosMedicao = f.pontosMedicao.map((p) => (p.id === id ? { ...p, alturaMm } : p));
  return { ok: true, facade: { ...f, pontosMedicao } };
}

/** Remove o ponto e as medidas dele; a fachada fica sempre com pelo menos um ponto. */
export function removeMeasurementPoint(f: Facade, id: string): PointEdit {
  if (!f.pontosMedicao.some((p) => p.id === id)) return fail('O ponto de medição não existe.');
  if (f.pontosMedicao.length <= 1)
    return fail('A fachada precisa de pelo menos um ponto de medição.');
  return {
    ok: true,
    facade: {
      ...f,
      pontosMedicao: f.pontosMedicao.filter((p) => p.id !== id),
      pontos: f.pontos.filter((p) => p.base !== id),
    },
  };
}

/**
 * Projeto antigo: dá a cota ao ponto de alvenaria (único colhido) e remove o ponto de estrutura, com
 * as medidas dele (a tela mostra a quantidade antes). Só atua em fachada legada.
 */
export function defineLegacyHeight(f: Facade, alturaMm: number): PointEdit {
  if (!isLegacy(f.pontosMedicao)) return fail('Esta fachada já tem as cotas definidas.');
  const wall = f.pontosMedicao.find((p) => p.id !== LEGACY_STRUCTURE_ID);
  if (!wall) return fail('O ponto de medição não existe.');
  const error = heightError({ ...f, pontosMedicao: [] }, alturaMm);
  if (error) return fail(error);
  return {
    ok: true,
    facade: {
      ...f,
      pontosMedicao: [{ ...wall, alturaMm }],
      pontos: f.pontos.filter((p) => p.base === wall.id),
    },
  };
}
