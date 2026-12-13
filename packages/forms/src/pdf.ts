/**
 * Escritor mínimo de PDF (ADR 0010): folhas A4, retângulos, texto Helvetica e QR. Determinístico e
 * sem metadados (sem autor, produtor nem data). O texto da folha vem do projeto e é reduzido ao
 * que a codificação Latin-1 da fonte padrão desenha; o resto vira "?".
 */
import { qrMatrix } from './qr';
import { PAGE_H, type FormPage, type Rect } from './layout';
import { assemblePdf, n, pdfText, PT } from './pdf-doc';

const rect = (r: Rect, op: 'f' | 'S') =>
  `${n(r.x * PT)} ${n((PAGE_H - r.y - r.h) * PT)} ${n(r.w * PT)} ${n(r.h * PT)} re ${op}\n`;

/** Largura aproximada de texto Helvetica (média por caractere) para alinhar à direita ou ao centro. */
const width = (text: string, size: number) => text.length * size * 0.5 * (25.4 / 72);

function pageContent(page: FormPage): string {
  let s = '0 g 0 G 0.3 w\n';
  for (const m of page.markers) s += rect(m, 'f');
  const qr = qrMatrix(page.qrPayload);
  if (qr) {
    const cell = page.qrRect.w / (qr.length + 2);
    qr.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark)
          s += rect(
            {
              x: page.qrRect.x + (x + 1) * cell,
              y: page.qrRect.y + (y + 1) * cell,
              w: cell,
              h: cell,
            },
            'f',
          );
      }),
    );
  }
  for (const t of page.texts) {
    const w = width(t.text, t.size);
    const x = t.align === 'right' ? t.x - w : t.align === 'center' ? t.x - w / 2 : t.x;
    s += `BT /${t.bold ? 'F2' : 'F1'} ${n(t.size)} Tf ${n(x * PT)} ${n((PAGE_H - t.y) * PT)} Td ${pdfText(t.text)} Tj ET\n`;
  }
  for (const f of page.fields) for (const b of f.boxes) s += rect(b, 'S');
  s += rect(page.notesRect, 'S');
  return s;
}

/** Bytes do PDF do formulário: uma página A4 por folha. */
export const formPdf = (pages: readonly FormPage[]): Uint8Array =>
  assemblePdf(pages.map(pageContent));

export { pdfText };
