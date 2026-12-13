/** Identificador da folha no QR: `fassad:1:<projeto>:<fachada>:<folha>:<total>:<código>` (ADR 0010). */
export interface SheetId {
  project: string;
  facade: string;
  index: number;
  total: number;
  code: string;
}

/** Ids que cabem no QR: sem `:` (separador) e de tamanho limitado. */
export const isQrId = (id: string) => /^[\w-]{1,64}$/.test(id);

export const buildQrPayload = (s: SheetId): string =>
  `fassad:1:${s.project}:${s.facade}:${s.index}:${s.total}:${s.code}`;

export function parseQrPayload(text: string | null): SheetId | null {
  const m = /^fassad:1:([\w-]{1,64}):([\w-]{1,64}):(\d{1,3}):(\d{1,3}):([0-9a-z]{8})$/.exec(
    text ?? '',
  );
  return m
    ? { project: m[1]!, facade: m[2]!, index: Number(m[3]), total: Number(m[4]), code: m[5]! }
    : null;
}
