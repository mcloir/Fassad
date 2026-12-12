/**
 * Foto do formulário na borda do navegador (ADR 0010): decodifica o arquivo para tons de cinza
 * (a decodificação por canvas descarta EXIF e qualquer metadado), lê o QR com o `BarcodeDetector`
 * quando o navegador tem, e gera miniaturas dos recortes. Nada sai do navegador.
 */
import { imageSize, MAX_PIXELS, type Gray } from '@fassad/forms';

/** Tamanho máximo do arquivo da foto (bytes). */
export const MAX_PHOTO_BYTES = 30 * 1024 * 1024;
/** Lado máximo da imagem decodificada: acima disso, reduz antes de ler. */
const MAX_SIDE = 4200;

export interface DecodedPhoto {
  gray: Gray;
  qr: string | null;
}

interface Detector {
  detect: (src: ImageBitmap) => Promise<Array<{ rawValue: string }>>;
}

async function readQr(bitmap: ImageBitmap): Promise<string | null> {
  const Ctor = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector })
    .BarcodeDetector;
  if (!Ctor) return null;
  try {
    const found = await new Ctor({ formats: ['qr_code'] }).detect(bitmap);
    return found[0]?.rawValue.slice(0, 300) ?? null;
  } catch {
    return null;
  }
}

/** Lê a foto escolhida; devolve mensagem de erro neutra se não for imagem legível ou passar do limite. */
export async function decodePhoto(file: File): Promise<DecodedPhoto | { error: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    return { error: 'Use uma foto JPEG, PNG ou WebP.' };
  }
  if (file.size > MAX_PHOTO_BYTES) return { error: 'A foto passa de 30 MB.' };
  // Dimensões declaradas no cabeçalho: recusa antes de decodificar (bomba de descompressão).
  const head = new Uint8Array(await file.slice(0, 131072).arrayBuffer());
  const size = imageSize(head);
  if (!size || size.w < 1 || size.h < 1) return { error: 'Não foi possível abrir a foto.' };
  if (size.w * size.h > MAX_PIXELS || Math.max(size.w, size.h) > 16384) {
    return { error: 'A foto é grande demais.' };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return { error: 'Não foi possível abrir a foto.' };
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    if (w * h > MAX_PIXELS) return { error: 'A foto é grande demais.' };
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { error: 'Não foi possível abrir a foto.' };
    ctx.drawImage(bitmap, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const data = new Uint8Array(w * h);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.round(
        0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!,
      );
    }
    return { gray: { w, h, data }, qr: await readQr(bitmap) };
  } finally {
    bitmap.close();
  }
}

/** Imagem em tons de cinza como URL de dados (miniatura do recorte). */
export function grayToUrl(g: Gray): string {
  const canvas = document.createElement('canvas');
  canvas.width = g.w;
  canvas.height = g.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(g.w, g.h);
  for (let i = 0; i < g.data.length; i++) {
    const v = g.data[i]!;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}
