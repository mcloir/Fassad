import { describe, expect, it } from 'vitest';
import {
  applyFormChanges,
  currentGapMm,
  entryStatus,
  formChanges,
  lockedMoves,
  parseDigits,
} from './form-reading';
import type { Facade, Project } from './model';
import { syntheticProject } from './samples/synthetic';

const project = (): Project =>
  syntheticProject({ id: 'proj-1', now: new Date('2026-11-22T12:00:00Z') });
const facade = (p = project()): Facade => p.fachadas[0]!;
const sorted = (f: Facade) => [...f.arames].sort((a, b) => a.xMm - b.xMm);

describe('parseDigits', () => {
  it('vazio é em branco; só dígitos; respeita o máximo', () => {
    expect(parseDigits('', 5)).toEqual({ ok: true, value: null });
    expect(parseDigits('  ', 5)).toEqual({ ok: true, value: null });
    expect(parseDigits(' 2 9 5 0', 5)).toEqual({ ok: true, value: 2950 });
    expect(parseDigits('12345', 5)).toEqual({ ok: true, value: 12345 });
    expect(parseDigits('123456', 5)).toMatchObject({ ok: false });
    expect(parseDigits('12,5', 5)).toMatchObject({ ok: false });
    expect(parseDigits('-3', 5)).toMatchObject({ ok: false });
    expect(parseDigits('=1', 5)).toMatchObject({ ok: false });
  });
});

describe('situação e mudanças', () => {
  it('distância: igual, alterada, inválida (primeiro arame, zero)', () => {
    const f = facade();
    const [a, b] = sorted(f);
    const gap = Math.round(currentGapMm(f, b!.id)!);
    expect(entryStatus(f, `d:${b!.id}`, gap, null)).toBe('igual');
    expect(entryStatus(f, `d:${b!.id}`, gap + 1, null)).toBe('alterada');
    expect(entryStatus(f, `d:${b!.id}`, 0, null)).toBe('invalida');
    expect(entryStatus(f, `d:${a!.id}`, 100, null)).toBe('invalida');
    expect(entryStatus(f, `d:${b!.id}`, null, null)).toBe('branco');
    expect(entryStatus(f, 'x:lixo', 5, null)).toBe('invalida');
  });

  it('medida: nova, alterada, igual; teto exato aceita e acima recusa; ponto desconhecido recusa', () => {
    const f = facade();
    const w = f.arames[0]!.id;
    const fl = f.pavimentos[0]!.id;
    const key = `m:${w}:${fl}:alvenaria`;
    const cur = f.pontos.find(
      (p) => p.arameId === w && p.pavimentoId === fl && p.base === 'alvenaria',
    );
    const base = cur?.medidaMm ?? null;
    if (base === null) expect(entryStatus(f, key, 40, null)).toBe('nova');
    else {
      expect(entryStatus(f, key, base, null)).toBe('igual');
      expect(entryStatus(f, key, base + 1, null)).toBe('alterada');
    }
    expect(entryStatus(f, key, 500, 500)).not.toBe('invalida');
    expect(entryStatus(f, key, 501, 500)).toBe('invalida');
    expect(entryStatus(f, `m:nao:${fl}:alvenaria`, 5, null)).toBe('invalida');
    expect(entryStatus(f, `m:${w}:${fl}:outra`, 5, null)).toBe('invalida');
  });

  it('formChanges ignora branco e igual, conta situações e junta rejeitadas', () => {
    const f = facade();
    const [, b, c] = sorted(f);
    const gapB = Math.round(currentGapMm(f, b!.id)!);
    const ch = formChanges(
      f,
      [
        { key: `d:${b!.id}`, valueMm: gapB },
        { key: `d:${c!.id}`, valueMm: gapB + 7 },
        { key: `m:${f.arames[0]!.id}:${f.pavimentos[0]!.id}:alvenaria`, valueMm: null },
        { key: 'zzz', valueMm: 3 },
      ],
      null,
    );
    expect(ch.counts).toEqual({ nova: 0, alterada: 1, igual: 1 });
    expect([...ch.distances]).toEqual([[c!.id, gapB + 7]]);
    expect(ch.measures).toEqual([]);
    expect(ch.rejected).toHaveLength(1);
  });
});

describe('applyFormChanges', () => {
  it('cada x novo = soma das distâncias; medidas gravadas na mesma passada', () => {
    const p = project();
    const f = facade(p);
    const [a, b, c] = sorted(f);
    const w = f.arames[0]!.id;
    const fl = f.pavimentos[0]!.id;
    const gb = Math.round(currentGapMm(f, b!.id)!);
    const gc = Math.round(currentGapMm(f, c!.id)!);
    const ch = formChanges(
      f,
      [
        { key: `d:${b!.id}`, valueMm: gb - 50 },
        { key: `d:${c!.id}`, valueMm: gc + 50 },
        { key: `m:${w}:${fl}:alvenaria`, valueMm: 77 },
      ],
      null,
    );
    const r = applyFormChanges(p, f.id, ch, false, new Date('2026-12-01T00:00:00Z'));
    if (!r.ok) throw new Error(r.error);
    const g = sorted(r.project.fachadas[0]!);
    expect(g[0]!.xMm).toBe(a!.xMm);
    expect(g[1]!.xMm).toBe(a!.xMm + gb - 50);
    expect(g[2]!.xMm).toBe(a!.xMm + gb - 50 + gc + 50);
    expect(
      r.project.fachadas[0]!.pontos.find(
        (x) => x.arameId === w && x.pavimentoId === fl && x.base === 'alvenaria',
      )?.medidaMm,
    ).toBe(77);
    expect(r.movedWires).toBeGreaterThan(0);
    // o projeto original não é alterado
    expect(sorted(facade(p))[1]!.xMm).toBe(b!.xMm);
  });

  it('recusa tudo quando um arame sairia da largura; fachada inexistente recusa', () => {
    const p = project();
    const f = facade(p);
    const b = sorted(f)[1]!;
    const ch = formChanges(f, [{ key: `d:${b.id}`, valueMm: f.larguraMm + 1 }], null);
    expect(applyFormChanges(p, f.id, ch, false, new Date())).toMatchObject({ ok: false });
    expect(applyFormChanges(p, 'nada', ch, false, new Date())).toMatchObject({ ok: false });
  });

  it('arame travado só se move com confirmação; lockedMoves conta', () => {
    const p = project();
    const f = facade(p);
    const b = sorted(f)[1]!;
    const lockedP: Project = {
      ...p,
      fachadas: p.fachadas.map((x) =>
        x.id === f.id
          ? { ...x, arames: x.arames.map((a) => (a.id === b.id ? { ...a, travado: true } : a)) }
          : x,
      ),
    };
    const lf = facade(lockedP);
    const gb = Math.round(currentGapMm(lf, b.id)!);
    const ch = formChanges(lf, [{ key: `d:${b.id}`, valueMm: gb - 100 }], null);
    expect(lockedMoves(lf, ch.distances)).toBe(1);
    const blocked = applyFormChanges(lockedP, f.id, ch, false, new Date());
    if (!blocked.ok) throw new Error(blocked.error);
    expect(sorted(blocked.project.fachadas[0]!)[1]!.xMm).toBe(b.xMm);
    const allowed = applyFormChanges(lockedP, f.id, ch, true, new Date());
    if (!allowed.ok) throw new Error(allowed.error);
    expect(sorted(allowed.project.fachadas[0]!)[1]!.xMm).toBe(sorted(f)[0]!.xMm + gb - 100);
  });
});
