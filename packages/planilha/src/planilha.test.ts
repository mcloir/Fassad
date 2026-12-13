import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { SURVEY_HEADER, readSurveyTable, syntheticProject, type Cell } from '@fassad/core';
import { readCsv, writeCsv } from './csv';
import { MAX_CELL_CHARS, neutralize, unneutralize } from './limits';
import { readSurveyFile, surveyCsv, surveyXlsx } from './survey';
import { tableCsv, tableXlsx } from './export';
import { readXlsx } from './xlsx-read';
import { columnName, writeXlsx } from './xlsx-write';
import { escapeXml, scanXml, type XmlHandler } from './xml';
import { MAX_ENTRY_BYTES, openZip } from './zip';

const NOW = new Date(2026, 10, 22, 12);
const project = () => syntheticProject({ id: 'p1', now: new Date('2026-11-22T12:00:00Z') });
const ignore: XmlHandler = { open: () => {}, close: () => {}, text: () => {} };

describe('neutralização de fórmulas', () => {
  it.each(['=CMD()', '+1', '-1', '@SUM(A1)', '\t=1', '\r1', '\n1', ' =1', '\u0001=1'])(
    'neutraliza %j e desfaz na volta',
    (text) => {
      expect(neutralize(text)).toBe(`'${text}`);
      expect(unneutralize(neutralize(text))).toBe(text);
    },
  );

  it('não mexe em texto comum nem em apóstrofo que não protege fórmula', () => {
    expect(neutralize('Norte')).toBe('Norte');
    expect(unneutralize("'Norte")).toBe("'Norte");
    expect(neutralize(neutralize('=1'))).toBe("''=1");
    for (const t of ["'=1", "''=1", "'Norte", "'", '', "'\t1"]) {
      expect(unneutralize(neutralize(t))).toBe(t);
    }
  });
});

describe('CSV', () => {
  it('BOM, separador ;, CRLF, instruções com #, vírgula decimal e aspas', () => {
    const text = writeCsv([['a;b', 'x"y', 142.5, null, '=1']], ['Leia antes']);
    expect(text).toBe('﻿# Leia antes\r\n"a;b";"x""y";142,5;;\'=1\r\n');
  });

  it('ida e volta preserva o texto', () => {
    const table: Cell[][] = [['=HYPERLINK("x")', 'linha\nquebrada', 'ok']];
    const back = readCsv(writeCsv(table));
    expect(back).toEqual({ ok: true, value: [['=HYPERLINK("x")', 'linha\nquebrada', 'ok']] });
  });

  it('detecta vírgula e tabulação como separador', () => {
    expect(readCsv('a,b\n1,2')).toEqual({
      ok: true,
      value: [
        ['a', 'b'],
        ['1', '2'],
      ],
    });
    expect(readCsv('a\tb\r\n1\t2')).toEqual({
      ok: true,
      value: [
        ['a', 'b'],
        ['1', '2'],
      ],
    });
  });

  it('recusa aspas sem fechar, NUL e passar dos limites', () => {
    expect(readCsv('"abc').ok).toBe(false);
    expect(readCsv('a\u0000b').ok).toBe(false);
    expect(readCsv('x'.repeat(MAX_CELL_CHARS + 1)).ok).toBe(false);
    expect(readCsv(Array.from({ length: 51 }, () => 'a').join(';')).ok).toBe(false);
    expect(readCsv('a\n'.repeat(100_002)).ok).toBe(false);
  });

  it('linhas vazias viram linha sem células', () => {
    expect(readCsv('a\n;;\nb')).toEqual({ ok: true, value: [['a'], [], ['b']] });
  });
});

describe('XML', () => {
  const hostile = ['<f>=1+1</f>', ']]>', 'a & b', `"aspas" e 'apóstrofo'`, 'ctrl\u0001\u001F', '￾'];

  it('escapa e remove o que o XML 1.0 não aceita', () => {
    expect(escapeXml('<a b="c">&\'')).toBe('&lt;a b=&quot;c&quot;&gt;&amp;&apos;');
    expect(escapeXml('a\u0000b￿c\uD800d')).toBe('abcd');
    expect(escapeXml('😀\t\n')).toBe('😀\t\n');
  });

  it('XLSX com nomes hostis: volta igual e sem <f>', () => {
    const bytes = writeXlsx([{ name: 'Levantamento', rows: [hostile] }], NOW);
    const files = unzipSync(bytes);
    expect(strFromU8(files['xl/worksheets/sheet1.xml']!)).not.toMatch(/<f[\s>]/);
    const back = readXlsx(bytes);
    expect(back.ok && back.value[0]).toEqual([
      '<f>=1+1</f>',
      ']]>',
      'a & b',
      `"aspas" e 'apóstrofo'`,
      'ctrl',
      '',
    ]);
  });

  it.each([
    '<!DOCTYPE x><a/>',
    '<!doctype x><a/>',
    '<a><!-- <!ENTITY e "x"> --></a>',
    '<a><![CDATA[x]]></a>',
    '<?xml version="1.0" encoding="UTF-16"?><a/>',
    '<a>&e;</a>',
    '<a>&#0;</a>',
    '<a>&#x110000;</a>',
    '<a>&#xD800;</a>',
    '<a>a & b</a>',
    '<a b="1" b="2"/>',
    `<a b="${'x'.repeat(1001)}"/>`,
    '<a><b></a>',
    '<a>',
    'texto solto',
    '<1a/>',
  ])('recusa %j', (xml) => {
    expect(scanXml(xml, ignore).ok).toBe(false);
  });

  it('recusa aninhamento acima de 32 e aceita 32', () => {
    const nest = (n: number) => '<a>'.repeat(n) + '</a>'.repeat(n);
    expect(scanXml(nest(32), ignore).ok).toBe(true);
    expect(scanXml(nest(33), ignore).ok).toBe(false);
    const start = Date.now();
    expect(scanXml(nest(10_000), ignore).ok).toBe(false);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('decodifica entidades padrão e numéricas válidas; pula comentário e instrução', () => {
    let text = '';
    const r = scanXml(
      '<?xml version="1.0" encoding="utf-8"?><!-- c --><a x=\'1>2\'>&lt;&#65;&#x42;&amp;</a>',
      {
        ...ignore,
        text: (t) => (text += t),
      },
    );
    expect(r.ok).toBe(true);
    expect(text).toBe('<AB&');
  });
});

// ---------------------------------------------------------------- ZIP

const u32 = (b: Uint8Array, i: number, v: number) =>
  new DataView(b.buffer, b.byteOffset).setUint32(i, v, true);
const u16 = (b: Uint8Array, i: number, v: number) =>
  new DataView(b.buffer, b.byteOffset).setUint16(i, v, true);

/** Posição do registro do diretório central da primeira entrada. */
function centralOf(b: Uint8Array): number {
  for (let i = b.length - 22; i >= 0; i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6) {
      return new DataView(b.buffer, b.byteOffset).getUint32(i + 16, true);
    }
  }
  throw new Error('sem EOCD');
}

describe('ZIP', () => {
  const small = () => zipSync({ 'a.xml': strToU8('<a/>') });

  it('lê entrada pelo nome exato', () => {
    const z = openZip(small());
    expect(z.ok && z.value.has('a.xml')).toBe(true);
    expect(z.ok && z.value.has('A.xml')).toBe(false);
    const r = z.ok ? z.value.read('a.xml') : null;
    expect(r?.ok && strFromU8(r.value)).toBe('<a/>');
  });

  it('bomba: tamanho declarado falso aborta sem descomprimir tudo', () => {
    const zero = new Uint8Array(20 * 1024 * 1024);
    const bytes = zipSync({ 'a.xml': zero }, { level: 9 });
    u32(bytes, centralOf(bytes) + 24, 1024);
    const z = openZip(bytes);
    const r = z.ok ? z.value.read('a.xml') : null;
    expect(r?.ok).toBe(false);
  });

  it('bomba: entrada acima de 32 MB é recusada', () => {
    const bytes = zipSync({ 'a.xml': new Uint8Array(MAX_ENTRY_BYTES + 1) }, { level: 9 });
    const z = openZip(bytes);
    expect(z.ok && z.value.read('a.xml').ok).toBe(false);
  });

  it('recusa mais de 64 entradas, criptografia, método desconhecido, ZIP64 e arquivo truncado', () => {
    const many = zipSync(
      Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`f${i}`, strToU8('x')])),
    );
    expect(openZip(many).ok).toBe(false);
    const enc = small();
    u16(enc, centralOf(enc) + 8, 1);
    expect(openZip(enc).ok).toBe(false);
    const method = small();
    u16(method, centralOf(method) + 10, 12);
    expect(openZip(method).ok).toBe(false);
    const z64 = small();
    u32(z64, centralOf(z64) + 24, 0xffffffff);
    expect(openZip(z64).ok).toBe(false);
    expect(openZip(small().subarray(0, 30)).ok).toBe(false);
    expect(openZip(new Uint8Array(0)).ok).toBe(false);
  });

  it('recusa nome repetido e cabeçalho local que não confere', () => {
    const dup = zipSync({ 'a.xml': strToU8('1'), 'b.xml': strToU8('2') });
    const c = centralOf(dup);
    const second = c + 46 + 5;
    dup[second + 46] = 'a'.charCodeAt(0);
    expect(openZip(dup).ok).toBe(false);
    const local = small();
    local[30] = 'z'.charCodeAt(0);
    const z = openZip(local);
    expect(z.ok && z.value.read('a.xml').ok).toBe(false);
  });
});

// ---------------------------------------------------------------- XLSX

describe('XLSX', () => {
  it('nomes de coluna', () => {
    expect([0, 25, 26, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
  });

  it('planilha de levantamento: entradas fixas, sem docProps e sem nome do projeto', () => {
    const p = project();
    const files = unzipSync(surveyXlsx(p, NOW));
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
    ]);
    const all = Object.values(files)
      .map((f) => strFromU8(f))
      .join('\n');
    expect(all).not.toContain(p.nome);
    expect(all).not.toMatch(/<f[\s>]|definedName|https?:\/\/(?!schemas\.openxmlformats\.org)/);
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
    expect(sheet).toContain('<sheetProtection sheet="1"');
    expect(sheet).toContain('hidden="1"');
  });

  it('ida e volta: o core lê a planilha emitida sem recusas', () => {
    const p = project();
    const table = readXlsx(surveyXlsx(p, NOW));
    if (!table.ok) throw new Error(table.error);
    expect(table.value[0]).toEqual([...SURVEY_HEADER]);
    const r = readSurveyTable(p, table.value);
    expect(r.ok && r.report.rejectedTotal).toBe(0);
    expect(r.ok && r.report.accepted).toBeGreaterThan(0);
  });

  it('CSV da planilha: o core lê sem recusas', () => {
    const p = project();
    const csv = readCsv(surveyCsv(p));
    if (!csv.ok) throw new Error(csv.error);
    const r = readSurveyTable(p, csv.value);
    expect(r.ok && r.report.rejectedTotal).toBe(0);
  });

  const sheetWith = (data: string, shared?: string) => {
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const files: Record<string, Uint8Array> = {
      'xl/workbook.xml': strToU8(
        `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="X" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      ),
      'xl/worksheets/sheet1.xml': strToU8(
        `<worksheet xmlns="${ns}"><dimension ref="A1:XFD1048576"/><sheetData>${data}</sheetData></worksheet>`,
      ),
    };
    if (shared !== undefined) files['xl/sharedStrings.xml'] = strToU8(`<sst>${shared}</sst>`);
    return zipSync(files);
  };

  it('lê tipos de célula do Excel e de outros programas', () => {
    const bytes = sheetWith(
      '<row r="1"><c r="A1" t="s"><v>1</v></c><c r="C1"><v>142.5</v></c><c r="D1" t="b"><v>1</v></c><c r="E1" t="e"><v>#N/A</v></c><c r="F1" t="str"><f>A1</f><v>x</v></c></row>' +
        '<row r="3"><c t="inlineStr"><is><t>sem ref</t></is></c><c><v>7</v></c></row>',
      '<si><t>a</t></si><si><r><t>b</t></r><r><t>c</t></r><rPh><t>fon</t></rPh></si>',
    );
    expect(readXlsx(bytes)).toEqual({
      ok: true,
      value: [['bc', null, 142.5, '1', null, 'x'], [], ['sem ref', 7]],
    });
  });

  it.each([
    ['célula em XFD1048576', '<row r="1"><c r="XFD1048576"><v>1</v></c></row>'],
    ['coluna além da 50', '<row r="1"><c r="AY1"><v>1</v></c></row>'],
    ['linha além de 100.001', '<row r="100002"><c r="A100002"><v>1</v></c></row>'],
    ['referência malformada', '<row r="1"><c r="1A"><v>1</v></c></row>'],
    ['linha malformada', '<row r="0"><c r="A1"><v>1</v></c></row>'],
    ['índice compartilhado inexistente', '<row r="1"><c r="A1" t="s"><v>9</v></c></row>'],
    [
      'texto longo demais',
      `<row r="1"><c r="A1" t="inlineStr"><is><t>${'x'.repeat(1001)}</t></is></c></row>`,
    ],
  ])('recusa %s rápido', (_name, data) => {
    const start = Date.now();
    expect(readXlsx(sheetWith(data, '')).ok).toBe(false);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('recusa aba fora de xl/worksheets e arquivo que não é XLSX', () => {
    const files = unzipSync(sheetWith('<row r="1"><c r="A1"><v>1</v></c></row>'));
    files['xl/_rels/workbook.xml.rels'] = strToU8(
      '<Relationships><Relationship Id="rId1" Target="../../x.xml"/></Relationships>',
    );
    expect(readXlsx(zipSync(files)).ok).toBe(false);
    expect(readXlsx(strToU8('não é zip')).ok).toBe(false);
  });
});

describe('arquivo escolhido', () => {
  it('confere extensão e assinatura', () => {
    const xlsx = surveyXlsx(project(), NOW);
    expect(readSurveyFile('a.XLSX', xlsx).ok).toBe(true);
    expect(readSurveyFile('a.csv', xlsx).ok).toBe(false);
    expect(readSurveyFile('a.xlsx', strToU8('a;b')).ok).toBe(false);
    expect(readSurveyFile('a.csv', strToU8('a;b')).ok).toBe(true);
    expect(readSurveyFile('a.csv', new Uint8Array([0x61, 0xff, 0x62])).ok).toBe(false);
    expect(readSurveyFile('a.txt', strToU8('a')).ok).toBe(false);
  });
});

describe('exportação de tabelas (Fase 8)', () => {
  const table: Cell[][] = [
    ['Fachada', 'Observação', 'Valor'],
    ['=HYPERLINK("x")', '@SUM(1)', 12.5],
    ['+1', '-2', null],
  ];

  it('CSV neutraliza fórmulas em toda célula de texto e usa vírgula decimal', () => {
    const csv = tableCsv(table);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'@SUM(1)");
    expect(csv).toContain("'+1");
    expect(csv).toContain("'-2");
    expect(csv).toContain('12,5');
    expect(readCsv(csv)).toMatchObject({
      ok: true,
      value: [table[0], ['=HYPERLINK("x")', '@SUM(1)', '12,5'], ['+1', '-2', '']],
    });
  });

  it('XLSX lê de volta o mesmo conteúdo e não leva autor nem empresa', () => {
    const bytes = tableXlsx('Pontos', table, new Date('2026-11-22T12:00:00Z'));
    expect(readXlsx(bytes)).toMatchObject({
      ok: true,
      value: [table[0], table[1], ['+1', '-2']],
    });
    const raw = Object.values(unzipSync(bytes))
      .map((b) => strFromU8(b))
      .join('\n');
    expect(raw).not.toMatch(/dc:creator|Company|lastModifiedBy/);
  });
});
