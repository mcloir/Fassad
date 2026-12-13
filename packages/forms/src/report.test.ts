import { describe, expect, it } from 'vitest';
import {
  buildSurface,
  facadeQuantities,
  meshQuantity,
  pointsTable,
  syntheticProject,
  taliscaCount,
  type Project,
} from '@fassad/core';
import { buildReport, thicknessBins, MAX_REPORT_PAGES, type ReportInput } from './report';

const text = (b: Uint8Array) => {
  let out = '';
  for (let i = 0; i < b.length; i += 8192) out += String.fromCharCode(...b.subarray(i, i + 8192));
  return out;
};
const project = (): Project =>
  syntheticProject({ id: 'p1', now: new Date('2026-11-22T12:00:00Z') });

function input(p: Project, over: Partial<ReportInput> = {}): ReportInput {
  const table = pointsTable(p).slice(1);
  return {
    projeto: p.nome,
    cenario: null,
    data: '22/11/2026',
    parametros: ['Espessura mínima de uma camada: 5 mm'],
    fachadas: p.fachadas.slice(0, 1).map((f) => {
      const surface = buildSurface(f, p.perfil);
      return {
        nome: f.nome,
        surface,
        q: facadeQuantities(f, surface),
        mesh: meshQuantity(f, surface, p.perfil),
        taliscas: taliscaCount(f, p.perfil).total,
        pontos: table.filter((r) => r[0] === f.nome),
      };
    }),
    ...over,
  };
}

describe('relatório PDF', () => {
  it('estrutura válida, sem metadados, com resumo, dois mapas e pontos', () => {
    const r = buildReport(input(project()));
    if (!r.ok) throw new Error(r.error);
    const pdf = text(r.bytes);
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).not.toMatch(/\/(Author|Producer|Creator|CreationDate|Title|Info)/);
    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    const offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(pdf.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
    const pages = Number(/\/Count (\d+)/.exec(pdf)![1]);
    expect(pages).toBeGreaterThanOrEqual(4);
    expect(pdf).toContain('Mapa de classes');
    expect(pdf).toContain('Mapa de espessura');
    expect(pdf).toContain(`p\\341gina 1 de ${pages}`);
  });

  it('o tamanho não cresce com a resolução do cálculo (mapa amostrado)', () => {
    const p = project();
    const fine = {
      ...p,
      perfil: { ...p.perfil, calculo: { ...p.perfil.calculo, resolucaoMm: 10 } },
    };
    const a = buildReport(input(p));
    const b = buildReport(input(fine));
    if (!a.ok || !b.ok) throw new Error('falhou');
    expect(b.bytes.length).toBeLessThan(a.bytes.length * 3);
  });

  it('é determinístico; texto com parênteses e controle não quebra o PDF', () => {
    const p = project();
    const i = input(p, { projeto: `Obra (A) \\ ${String.fromCharCode(0x202e)}\n` });
    const a = buildReport(i);
    const b = buildReport(i);
    if (!a.ok || !b.ok) throw new Error('falhou');
    expect(text(a.bytes)).toBe(text(b.bytes));
    expect(text(a.bytes)).not.toContain(String.fromCharCode(0x202e));
  });

  it('sem fachadas ou páginas demais: erro, não PDF', () => {
    expect(buildReport(input(project(), { fachadas: [] }))).toMatchObject({ ok: false });
    const p = project();
    const one = input(p).fachadas[0]!;
    const many = Array.from({ length: MAX_REPORT_PAGES }, () => one);
    expect(buildReport(input(p, { fachadas: many }))).toMatchObject({ ok: false });
  });
});

describe('faixas de espessura do mapa', () => {
  it('limites exatos, valor constante, não finitos e vazio', () => {
    const b = thicknessBins([10, 20, 30, 40, 50, 60], 5)!;
    expect(b.lo).toBe(10);
    expect(b.bin(10)).toBe(0);
    expect(b.bin(60)).toBe(4);
    expect(b.bin(22)).toBe(1);
    const k = thicknessBins([25, 25, Number.NaN], 5)!;
    expect(k.step).toBe(1);
    expect(k.bin(25)).toBe(0);
    expect(thicknessBins([Number.NaN, Infinity], 5)).toBeNull();
    expect(thicknessBins([], 5)).toBeNull();
  });
});
