/**
 * Escrita do XLSX (ADR 0004): entradas fixas, sem `docProps`, sem nomes definidos nem comentários;
 * texto sempre como string em linha, escapado e com fórmula neutralizada; nunca `<f>`.
 */
import { strToU8, zipSync } from 'fflate';
import type { Cell } from '@fassad/core';
import { neutralize } from './limits';
import { escapeXml } from './xml';

export interface XlsxColumn {
  width: number;
  hidden?: boolean;
  /** Desbloqueada na planilha protegida (a equipe preenche). */
  editable?: boolean;
  /** Formato texto (o Excel não converte o que for digitado, ex.: datas). */
  text?: boolean;
}

export interface XlsxSheet {
  /** Nome fixo da aba (constante do código, nunca dado de projeto). */
  name: string;
  rows: readonly (readonly Cell[])[];
  columns?: readonly XlsxColumn[];
  /** Cabeçalho congelado e em negrito, e planilha protegida sem senha. */
  header?: boolean;
}

// Estilos: 0 padrão · 1 cabeçalho · 2 chave/nome bloqueado (cinza) · 3 editável · 4 editável texto
const STYLE = { plain: 0, header: 1, locked: 2, editable: 3, editableText: 4 } as const;

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export function columnName(index: number): string {
  let n = index + 1;
  let name = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    name = String.fromCharCode(65 + r) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function styleOf(sheet: XlsxSheet, row: number, col: number): number {
  if (!sheet.header) return STYLE.plain;
  if (row === 0) return STYLE.header;
  const c = sheet.columns?.[col];
  if (!c?.editable) return STYLE.locked;
  return c.text ? STYLE.editableText : STYLE.editable;
}

function cellXml(cell: Cell, ref: string, style: number): string {
  const s = style ? ` s="${style}"` : '';
  if (cell === null || cell === '') return style ? `<c r="${ref}"${s}/>` : '';
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? `<c r="${ref}"${s}><v>${cell}</v></c>` : `<c r="${ref}"${s}/>`;
  }
  const text = escapeXml(neutralize(cell));
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function sheetXml(sheet: XlsxSheet): string {
  const width = Math.max(sheet.columns?.length ?? 0, ...sheet.rows.map((r) => r.length));
  const cols = (sheet.columns ?? [])
    .map((c, i) => {
      const hidden = c.hidden ? ' hidden="1"' : '';
      const style = sheet.header && c.editable ? ` style="${c.text ? 4 : 3}"` : '';
      return `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"${hidden}${style}/>`;
    })
    .join('');
  const rows = sheet.rows
    .map((row, r) => {
      const cells = Array.from({ length: width }, (_, c) =>
        cellXml(row[c] ?? null, `${columnName(c)}${r + 1}`, styleOf(sheet, r, c)),
      ).join('');
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join('');
  const view = sheet.header
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  const protection = sheet.header
    ? '<sheetProtection sheet="1" objects="1" scenarios="1" formatColumns="0" formatRows="0"/>'
    : '';
  return (
    `${DECL}<worksheet xmlns="${NS}" xmlns:r="${REL_NS}">${view}` +
    `<sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}` +
    `<sheetData>${rows}</sheetData>${protection}</worksheet>`
  );
}

const STYLES =
  `${DECL}<styleSheet xmlns="${NS}">` +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFEEEEEE"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="5">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
  '<xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0" applyFill="1"/>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyProtection="1"><protection locked="0"/></xf>' +
  '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyProtection="1"><protection locked="0"/></xf>' +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/** Pacote XLSX com as abas dadas. `now` fixa a data dos itens do ZIP (só o dia, em hora local). */
export function writeXlsx(sheets: readonly XlsxSheet[], now: Date): Uint8Array {
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const sheetEntries = sheets.map((_, i) => `xl/worksheets/sheet${i + 1}.xml`);
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        `<Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/>` +
        sheetEntries
          .map((e) => `<Override PartName="/${e}" ContentType="${ct}.worksheet+xml"/>`)
          .join('') +
        `<Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/></Types>`,
    ),
    '_rels/.rels': strToU8(
      `${DECL}<Relationships xmlns="${PKG_REL}"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `${DECL}<workbook xmlns="${NS}" xmlns:r="${REL_NS}"><bookViews><workbookView/></bookViews><sheets>` +
        sheets
          .map(
            (s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
          )
          .join('') +
        '</sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `${DECL}<Relationships xmlns="${PKG_REL}">` +
        sheets
          .map(
            (_, i) =>
              `<Relationship Id="rId${i + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
          )
          .join('') +
        `<Relationship Id="rId${sheets.length + 1}" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`,
    ),
    'xl/styles.xml': strToU8(STYLES),
  };
  sheets.forEach((s, i) => (files[sheetEntries[i]!] = strToU8(sheetXml(s))));
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return zipSync(files, { level: 6, mtime: day });
}
