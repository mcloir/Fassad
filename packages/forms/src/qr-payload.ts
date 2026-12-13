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

/** Folha do formulário atual que a foto representa, ou a mensagem de erro (PT-BR) para o operador. */
export function matchSheet<P extends { index: number; fingerprint: string }>(input: {
  qrText: string | null;
  projectId: string;
  facadeId: string;
  pages: readonly P[];
  manualSheet: number;
  manualCode: string;
}): { ok: true; page: P } | { ok: false; error: string } {
  const qr = parseQrPayload(input.qrText);
  if (input.qrText && (!qr || qr.project !== input.projectId || qr.facade !== input.facadeId)) {
    return { ok: false, error: 'Esta folha não é deste projeto e fachada.' };
  }
  const page = input.pages.find((p) => p.index === (qr ? qr.index : input.manualSheet));
  if (!page) return { ok: false, error: 'A folha não existe no formulário atual desta fachada.' };
  const code = qr ? qr.code : input.manualCode.trim().toLowerCase();
  if (code !== page.fingerprint) {
    return {
      ok: false,
      error: qr
        ? 'Formulário desatualizado: arames ou pavimentos mudaram. Emita o formulário de novo.'
        : 'O código digitado não confere com a folha escolhida. Confira o código impresso no cabeçalho.',
    };
  }
  return { ok: true, page };
}
