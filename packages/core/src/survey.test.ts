import { describe, expect, it } from 'vitest';
import { checkProject } from './project-file';
import { appendWire, nextWireLabel, putWire, removeWire, sortedWires } from './project';
import { syntheticProject } from './samples/synthetic';
import {
  MAX_REPORTED,
  SURVEY_HEADER,
  SURVEY_INSTRUCTIONS,
  applySurvey,
  formatSurveyDate,
  localIsoDate,
  missingPoints,
  parseMeasure,
  parseSurveyDate,
  pointKey,
  readSurveyTable,
  setMeasure,
  surveyFileName,
  surveyTable,
  type Cell,
} from './survey';
import type { Project } from './model';

const NOW = new Date('2026-11-22T12:00:00.000Z');
const project = (): Project => syntheticProject({ id: 'p1', now: NOW });

/** Projeto pequeno: 1 fachada, 2 arames, 2 pavimentos, um ponto medido. */
function small(): Project {
  const p = project();
  const f = p.fachadas[0]!;
  const floors = [...f.pavimentos].sort((a, b) => a.cotaMm - b.cotaMm).slice(0, 2);
  const wires = sortedWires(f).slice(0, 2);
  const keep = new Set(floors.map((x) => x.id));
  const keepW = new Set(wires.map((x) => x.id));
  return {
    ...p,
    fachadas: [
      {
        ...f,
        pavimentos: floors,
        arames: wires,
        vaos: [],
        juntasVerticaisMm: [],
        zonasTela: [],
        areas: [],
        pontos: f.pontos
          .filter((pt) => keep.has(pt.pavimentoId) && keepW.has(pt.arameId))
          .map((pt) => ({
            ...pt,
            medidaMm:
              pt.arameId === wires[0]!.id &&
              pt.pavimentoId === floors[0]!.id &&
              pt.base === 'alvenaria'
                ? 150
                : null,
            observacao: '',
          })),
      },
    ],
  };
}

const cols = Object.fromEntries(SURVEY_HEADER.map((h, i) => [h, i])) as Record<
  (typeof SURVEY_HEADER)[number],
  number
>;

function withMeasure(
  table: Cell[][],
  row: number,
  value: Cell,
  extra: Partial<Record<string, Cell>> = {},
) {
  const copy = table.map((r) => [...r]);
  copy[row]![cols['Medida (mm)']] = value;
  for (const [k, v] of Object.entries(extra)) copy[row]![cols[k as keyof typeof cols]] = v ?? null;
  return copy;
}

describe('medida', () => {
  it.each([
    ['0', 0],
    ['10000', 10000],
    ['140', 140],
    ['140,5', 140.5],
    ['140.25', 140.25],
    [' 140 ', 140],
    [140.256, 140.26],
    [0, 0],
  ] as [Cell, number][])('aceita %j', (cell, value) => {
    expect(parseMeasure(cell)).toEqual({ ok: true, value });
  });

  it.each([
    '-0,01',
    '10000,01',
    '140,255',
    '1.400',
    '1E3',
    '0x10',
    'NaN',
    'Infinity',
    '1.400,5',
    '14 0',
    '+140',
  ])('recusa o texto %j', (text) => {
    expect(parseMeasure(text).ok).toBe(false);
  });

  it('recusa números fora da faixa ou não finitos', () => {
    for (const n of [-0.01, 10000.01, Number.NaN, Number.POSITIVE_INFINITY, -0]) {
      expect(parseMeasure(n).ok).toBe(false);
    }
  });

  it('vazio é sem medida', () => {
    expect(parseMeasure(null)).toEqual({ ok: true, value: null });
    expect(parseMeasure('  ')).toEqual({ ok: true, value: null });
  });

  it('teto do perfil: aceita até o limite exato e recusa acima, em texto e em número', () => {
    expect(parseMeasure('500', 500)).toEqual({ ok: true, value: 500 });
    expect(parseMeasure(500, 500)).toEqual({ ok: true, value: 500 });
    expect(parseMeasure('500,01', 500).ok).toBe(false);
    expect(parseMeasure(500.01, 500).ok).toBe(false);
    expect(parseMeasure('0', 500)).toEqual({ ok: true, value: 0 });
    expect(parseMeasure(null, 500)).toEqual({ ok: true, value: null });
  });

  it('sem teto no perfil, vale só a faixa fixa de 0 a 10.000 mm', () => {
    expect(parseMeasure('5000', null)).toEqual({ ok: true, value: 5000 });
    expect(parseMeasure('10000,01', null).ok).toBe(false);
  });

  it('a mensagem do teto cita o limite do perfil, não o valor digitado', () => {
    const r = parseMeasure('987', 500);
    expect(!r.ok && r.error).toContain('500 mm');
    expect(!r.ok && r.error).not.toContain('987');
  });

  it('a mensagem não repete o conteúdo', () => {
    const r = parseMeasure('segredo123');
    expect(r.ok || r.error.includes('segredo')).toBe(false);
  });
});

describe('data', () => {
  it.each([
    ['22/11/2026', '2026-11-22'],
    ['1/3/1900', '1900-03-01'],
    ['29/02/2024', '2024-02-29'],
    ['2026-11-22', '2026-11-22'],
    ['31/12/2100', '2100-12-31'],
    [61, '1900-03-01'],
    [73415, '2100-12-31'],
    [46348, '2026-11-22'],
  ] as [Cell, string][])('aceita %j', (cell, iso) => {
    expect(parseSurveyDate(cell)).toEqual({ ok: true, value: iso });
  });

  it.each([
    '29/02/2025',
    '30/02/2024',
    '31/12/1899',
    '01/01/2101',
    '22-11-2026',
    '2026-13-01',
    0,
    59,
    60,
    73416,
    61.5,
  ] as Cell[])('recusa %j', (cell) => {
    expect(parseSurveyDate(cell).ok).toBe(false);
  });

  it('vazio mantém a data', () => {
    expect(parseSurveyDate('')).toEqual({ ok: true, value: null });
  });

  it('formata e gera a data local', () => {
    expect(formatSurveyDate('2026-11-22')).toBe('22/11/2026');
    expect(localIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('planilha-modelo', () => {
  it('cabeçalho e uma linha por arame × pavimento × base', () => {
    const p = project();
    const table = surveyTable(p);
    expect(table[0]).toEqual([...SURVEY_HEADER]);
    const expected = p.fachadas.reduce((n, f) => n + f.arames.length * f.pavimentos.length * 2, 0);
    expect(table).toHaveLength(expected + 1);
  });

  it('ordena por arame (x), pavimento (de baixo para cima) e base, com cota e posição em m', () => {
    const p = small();
    const f = p.fachadas[0]!;
    const [w1, w2] = sortedWires(f);
    const table = surveyTable(p);
    expect(table.slice(1).map((r) => [r[cols.Arame], r[cols.Base]])).toEqual([
      [w1!.rotulo, 'Alvenaria'],
      [w1!.rotulo, 'Estrutura'],
      [w1!.rotulo, 'Alvenaria'],
      [w1!.rotulo, 'Estrutura'],
      [w2!.rotulo, 'Alvenaria'],
      [w2!.rotulo, 'Estrutura'],
      [w2!.rotulo, 'Alvenaria'],
      [w2!.rotulo, 'Estrutura'],
    ]);
    expect(table[1]![cols['Cota do piso (m)']]).toBe(0);
    expect(table[1]![cols['Posição do arame (m)']]).toBe(w1!.xMm / 1000);
  });

  it('nome de arquivo neutro e instruções sem URL', () => {
    expect(surveyFileName('xlsx', new Date(2026, 10, 22))).toBe(
      'fassad-levantamento-2026-11-22.xlsx',
    );
    expect(SURVEY_INSTRUCTIONS.join(' ')).not.toMatch(/https?:|www\./i);
  });
});

describe('importação', () => {
  it('ida e volta sem mudança: tudo aceito, nada sobrescrito', () => {
    const p = project();
    const r = readSurveyTable(p, surveyTable(p));
    if (!r.ok) throw new Error(r.error);
    const measured = p.fachadas.reduce(
      (n, f) => n + f.pontos.filter((pt) => pt.medidaMm !== null).length,
      0,
    );
    expect(r.report.accepted).toBe(measured);
    expect(r.report.rejectedTotal).toBe(0);
    expect(r.report.overwrittenTotal).toBe(0);
    expect(r.report.missing).toBe(missingPoints(p));
  });

  it('aceita, conta em branco, sobrescrita e faltando', () => {
    const p = small();
    let t = surveyTable(p);
    t = withMeasure(t, 1, '160', { 'Data (dd/mm/aaaa)': '01/12/2026', Observação: 'ok' });
    t = withMeasure(t, 2, '142,5');
    const r = readSurveyTable(p, t);
    if (!r.ok) throw new Error(r.error);
    expect(r.report.accepted).toBe(2);
    expect(r.report.blank).toBe(6);
    expect(r.report.overwrittenTotal).toBe(1);
    expect(r.report.overwritten[0]).toMatchObject({ antes: 150, depois: 160 });
    expect(r.report.missing).toBe(6);
    const applied = applySurvey(p, r.updates, NOW);
    expect(checkProject(applied).ok).toBe(true);
    const f = applied.fachadas[0]!;
    const pt = f.pontos.find((x) => x.medidaMm === 160)!;
    expect(pt).toMatchObject({ data: '2026-12-01', observacao: 'ok' });
    expect(missingPoints(applied)).toBe(6);
  });

  it('aplica 100.000 atualizações de uma fachada em tempo linear', () => {
    const p = project();
    const f = p.fachadas[0]!;
    const updates = Array.from({ length: 100_000 }, (_, i) => ({
      fachadaId: f.id,
      arameId: `w${i % 500}`,
      pavimentoId: `p${Math.floor(i / 1000)}`,
      base: i % 2 === 0 ? ('alvenaria' as const) : ('estrutura' as const),
      medidaMm: 150,
      data: null,
      observacao: null,
    }));
    const t0 = Date.now();
    const out = applySurvey(p, updates, NOW);
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(out.fachadas[0]!.pontos.length).toBeGreaterThan(f.pontos.length);
  });

  it('recusa fachada com arames × pavimentos × bases acima do teto de pontos', () => {
    const p = project();
    const f = p.fachadas[0]!;
    const wires = Array.from({ length: 500 }, (_, i) => ({
      id: `w${i}`,
      rotulo: `W${i}`,
      xMm: i,
      travado: false,
    }));
    const floors = Array.from({ length: 101 }, (_, i) => ({
      id: `p${i}`,
      nome: `P${i}`,
      cotaMm: i * 3000,
      alturaMm: 2900,
    }));
    const big = {
      ...p,
      fachadas: [{ ...f, arames: wires, pavimentos: floors, pontos: [], vaos: [] }],
    };
    const r = checkProject(big);
    expect(r.ok).toBe(false);
    const fits = { ...big, fachadas: [{ ...big.fachadas[0]!, pavimentos: floors.slice(0, 100) }] };
    expect(checkProject(fits).ok).toBe(true);
  });

  it('separa novas, sobrescritas e iguais, e conta os pontos fora da planilha', () => {
    const p = small();
    let t = surveyTable(p);
    t = withMeasure(t, 1, '150'); // igual à gravada
    t = withMeasure(t, 2, '161'); // ponto sem medida: nova
    t = withMeasure(t, 3, '171'); // nova
    const r = readSurveyTable(
      p,
      t.filter((_, i) => i < 8),
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.report).toMatchObject({ accepted: 3, added: 2, unchanged: 1, overwrittenTotal: 0 });
    expect(r.report.notListed).toBe(1);
    expect(r.report).toMatchObject({ minMm: 150, maxMm: 171, zeros: 0 });
    const zero = readSurveyTable(p, withMeasure(surveyTable(p), 2, '0'));
    expect(zero.ok && zero.report).toMatchObject({ minMm: 0, maxMm: 150, zeros: 1 });
    const changed = readSurveyTable(p, withMeasure(surveyTable(p), 1, '151'));
    expect(changed.ok && changed.report).toMatchObject({ overwrittenTotal: 1, notListed: 0 });
  });

  it('acha o cabeçalho depois das instruções e com colunas em outra ordem', () => {
    const p = small();
    const t = withMeasure(surveyTable(p), 3, 145);
    const reordered = t.map((row) => [...row].reverse());
    const r = readSurveyTable(p, [['# instruções'], [], ...reordered]);
    expect(r.ok && r.report.accepted).toBe(2);
  });

  it('sem cabeçalho: recusa a planilha', () => {
    const r = readSurveyTable(small(), [
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(r.ok).toBe(false);
  });

  it('cabeçalho depois da linha 50 não é procurado', () => {
    const p = small();
    const filler: Cell[][] = Array.from({ length: 50 }, () => ['x']);
    expect(readSurveyTable(p, [...filler, ...surveyTable(p)]).ok).toBe(false);
    expect(readSurveyTable(p, [...filler.slice(1), ...surveyTable(p)]).ok).toBe(true);
  });

  it('recusa linha a linha, com o número da linha e sem o conteúdo', () => {
    const p = small();
    let t = surveyTable(p);
    t = withMeasure(t, 1, '1.400');
    t = withMeasure(t, 2, '20000');
    t = withMeasure(t, 3, '140', { 'Data (dd/mm/aaaa)': '30/02/2026' });
    t = withMeasure(t, 4, '140', { Fachada: 'Outra' });
    t = withMeasure(t, 5, '140', { 'Chave (não altere)': 'zz:yy:xx:alvenaria' });
    t = withMeasure(t, 6, '140', { 'Posição do arame (m)': 99 });
    t = withMeasure(t, 7, '140', { Observação: 'a\u202eb' });
    t = withMeasure(t, 8, '141');
    t.push([...t[8]!]);
    const r = readSurveyTable(p, t);
    if (!r.ok) throw new Error(r.error);
    expect(r.report.rejected.map((x) => x.linha)).toEqual([2, 3, 4, 5, 6, 7, 8, 10]);
    expect(r.report.accepted).toBe(1);
    expect(JSON.stringify(r.report)).not.toContain('Outra');
  });

  it.each([
    '__proto__:x:y:alvenaria',
    'constructor:a:b:estrutura',
    'a:b:alvenaria',
    'a:b:c:d:alvenaria',
    'a:b:c:telhado',
    `${'a'.repeat(64)}:${'b'.repeat(64)}:${'c'.repeat(64)}:alvenaria`,
  ])('recusa a chave %j sem efeito colateral', (key) => {
    const p = small();
    const t = withMeasure(surveyTable(p), 1, '140', { 'Chave (não altere)': key });
    const r = readSurveyTable(p, t);
    expect(r.ok && r.report.rejectedTotal).toBe(1);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('recusa medida acima do teto do perfil e aceita a do limite exato', () => {
    const p = small();
    let t = surveyTable(p);
    t = withMeasure(t, 1, '500');
    t = withMeasure(t, 2, '500,01');
    t = withMeasure(t, 3, '5000');
    const r = readSurveyTable(p, t);
    if (!r.ok) throw new Error(r.error);
    expect(r.report.accepted).toBe(1);
    expect(r.report.maxMm).toBe(500);
    expect(r.report.rejected.map((x) => x.linha)).toEqual([3, 4]);
    expect(r.report.rejected[0]!.motivo).toContain('máximo plausível');
  });

  it('perfil sem teto aceita medida alta dentro da faixa fixa', () => {
    const p = small();
    const open = {
      ...p,
      perfil: { ...p.perfil, levantamento: { ...p.perfil.levantamento, medidaMaximaMm: null } },
    };
    const r = readSurveyTable(open, withMeasure(surveyTable(open), 1, '5000'));
    expect(r.ok && [r.report.accepted, r.report.rejectedTotal]).toEqual([1, 0]);
  });

  it('cota mudou depois de emitir: a linha é recusada', () => {
    const p = small();
    const t = withMeasure(surveyTable(p), 3, '140');
    const f = p.fachadas[0]!;
    const moved: Project = {
      ...p,
      fachadas: [{ ...f, arames: f.arames.map((a) => ({ ...a, xMm: a.xMm + 10 })) }],
    };
    const r = readSurveyTable(moved, t);
    // a linha preenchida agora e a que já vinha medida (150 mm) não conferem mais
    expect(r.ok && r.report.rejectedTotal).toBe(2);
  });

  it('confere cota e posição com tolerância de 5 mm, em número ou texto', () => {
    const p = small();
    const x = sortedWires(p.fachadas[0]!)[0]!.xMm / 1000;
    const ok = withMeasure(surveyTable(p), 1, '140', {
      'Posição do arame (m)': String(x + 0.005).replace('.', ','),
    });
    const bad = withMeasure(surveyTable(p), 1, '140', { 'Posição do arame (m)': x + 0.006 });
    expect(readSurveyTable(p, ok).ok && readSurveyTable(p, ok)).toMatchObject({
      report: { accepted: 1 },
    });
    expect(readSurveyTable(p, bad)).toMatchObject({ report: { rejectedTotal: 1 } });
  });

  it('lista no máximo MAX_REPORTED recusas, com o total', () => {
    const p = project();
    const t = surveyTable(p).map((row, i) =>
      i === 0 ? row : row.map((c, j) => (j === cols['Medida (mm)'] ? 'x' : c)),
    );
    const r = readSurveyTable(p, t);
    if (!r.ok) throw new Error(r.error);
    expect(r.report.rejected).toHaveLength(MAX_REPORTED);
    expect(r.report.rejectedTotal).toBe(t.length - 1);
  });

  it('sem atualizações, applySurvey devolve o mesmo projeto', () => {
    const p = small();
    expect(applySurvey(p, [], NOW)).toBe(p);
  });
});

describe('grade', () => {
  it('grava, cria e apaga medida', () => {
    const p = small();
    const f = p.fachadas[0]!;
    const [w] = sortedWires(f);
    const floor = f.pavimentos[1]!;
    const key = { arameId: w!.id, pavimentoId: floor.id, base: 'estrutura' as const };
    const set = setMeasure(f, key, 133, '2026-12-12');
    const pt = set.pontos.find(
      (x) => pointKey({ ...x, fachadaId: f.id }) === pointKey({ ...key, fachadaId: f.id }),
    )!;
    expect(pt).toMatchObject({ medidaMm: 133, data: '2026-12-12' });
    const cleared = setMeasure(set, key, null, '2026-12-13');
    expect(cleared.pontos.find((x) => x === cleared.pontos[set.pontos.indexOf(pt)])).toMatchObject({
      medidaMm: null,
      data: '2026-12-12',
    });
    const without = { ...f, pontos: [] };
    expect(setMeasure(without, key, null, '2026-12-12')).toBe(without);
    expect(setMeasure(without, key, 120, '2026-12-12').pontos).toHaveLength(1);
  });
});

describe('arames', () => {
  it('acrescenta, edita e remove (com os pontos)', () => {
    const f = small().fachadas[0]!;
    const label = nextWireLabel(f);
    const added = appendWire(f, { id: 'w-novo', rotulo: label, xMm: 1 });
    expect(added.arames.at(-1)).toMatchObject({ rotulo: label, travado: false });
    const moved = putWire(added, { ...added.arames.at(-1)!, xMm: 2 });
    expect(moved.arames.at(-1)!.xMm).toBe(2);
    const id = f.arames[0]!.id;
    const removed = removeWire(f, id);
    expect(removed.arames.some((a) => a.id === id)).toBe(false);
    expect(removed.pontos.some((pt) => pt.arameId === id)).toBe(false);
  });

  it('rótulo sugerido é o primeiro A<n> livre', () => {
    expect(nextWireLabel({ arames: [] })).toBe('A1');
    const w = (rotulo: string) => ({ id: rotulo, rotulo, xMm: 0, travado: false });
    expect(nextWireLabel({ arames: [w('A1'), w('A3')] })).toBe('A2');
  });

  it('o modelo recusa rótulo repetido e posição repetida na fachada', () => {
    const p = small();
    const f = p.fachadas[0]!;
    const [a, b] = f.arames;
    const dupLabel = { ...p, fachadas: [{ ...f, arames: [a!, { ...b!, rotulo: a!.rotulo }] }] };
    const dupX = { ...p, fachadas: [{ ...f, arames: [a!, { ...b!, xMm: a!.xMm }] }] };
    expect(checkProject(dupLabel).ok).toBe(false);
    expect(checkProject(dupX).ok).toBe(false);
  });
});
