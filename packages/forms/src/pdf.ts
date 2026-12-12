/**
 * Escritor mínimo de PDF (ADR 0010): folhas A4, retângulos, texto Helvetica e QR. Determinístico e
 * sem metadados (sem autor, produtor nem data). O texto da folha vem do projeto e é reduzido ao
 * que a codificação Latin-1 da fonte padrão desenha; o resto vira "?".
 */
import { qrMatrix } from './qr';
import { PAGE_H, PAGE_W, type FormPage, type Rect } from './layout';

const PT = 72 / 25.4;
const n = (v: number) => (Math.round(v * 100) / 100).toString();

/** Texto como literal de PDF: Latin-1, com escape de ( ) \ e sem caracteres de controle. */
export function pdfText(text: string): string {
  let out = '';
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (ch === '(' || ch === ')' || ch === '\\') out += `\\${ch}`;
    else if (c >= 0x20 && c < 0x7f) out += ch;
    else if (c >= 0xa0 && c <= 0xff) out += `\\${c.toString(8).padStart(3, '0')}`;
    else out += '?';
  }
  return `(${out})`;
}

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

/** Bytes do PDF (ASCII) com uma página A4 por folha. */
export function formPdf(pages: readonly FormPage[]): Uint8Array {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body) && objects.length;
  const catalog = add('');
  const tree = add('');
  const f1 = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  );
  const f2 = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );
  const kids: number[] = [];
  for (const p of pages) {
    const content = pageContent(p);
    const c = add(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
    kids.push(
      add(
        `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${n(PAGE_W * PT)} ${n(PAGE_H * PT)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`,
      ),
    );
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] =
    `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
