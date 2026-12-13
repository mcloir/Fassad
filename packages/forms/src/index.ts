export {
  buildFormLayout,
  DIST_DIGITS,
  fieldWidth,
  MARKER_CENTERS,
  MAX_PAGES,
  measureDigits,
  PAGE_H,
  PAGE_W,
  type FormField,
  type FormLayout,
  type FormPage,
  type FormText,
  type Rect,
} from './layout';
export { formPdf, pdfText } from './pdf';
export { qrMatrix, QR_MAX_BYTES, type QrMatrix } from './qr';
export {
  boxInk,
  crop,
  findMarkers,
  homography,
  INK_BLANK,
  INK_FILLED,
  MAX_PIXELS,
  otsu,
  rectify,
  union,
  type BoxInk,
  type Gray,
  type Ink,
  type Markers,
  type Pt,
} from './vision';
export { imageSize, type ImageSize } from './header';
export { fingerprintOf } from './layout';
export {
  buildReport,
  MAX_REPORT_PAGES,
  type ReportFacade,
  type ReportInput,
  type ReportResult,
} from './report';
export { matchSheet, parseQrPayload, type SheetId } from './qr-payload';
