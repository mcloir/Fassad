import { describe, expect, it } from 'vitest';
import {
  decisionPoints,
  neighborPoint,
  plannedThicknessMm,
  decisionKey,
  snapTarget,
  SNAP_RADIUS_PX,
  type SnapCandidate,
} from './decision';
import { measuredPoints } from './critical-point';
import { exampleProfile } from './profile';
import { syntheticProject } from './samples/synthetic';
import { projectSchema } from './model';

const cand = (key: string, px: number, py: number, tMm = 30, xMm = px, cotaMm = py) =>
  ({ key, px, py, tMm, xMm, cotaMm }) satisfies SnapCandidate;

describe('plannedThicknessMm', () => {
  it('soma Δ e ajuste do pavimento à espessura medida', () => {
    expect(plannedThicknessMm(30, 5)).toBe(35);
    expect(plannedThicknessMm(30, -5, 2)).toBe(27);
    expect(plannedThicknessMm(-3, 10)).toBe(7);
  });
});

describe('snapTarget', () => {
  const a = cand('a', 100, 100);
  it('inclui o raio exato e exclui um pouco além', () => {
    expect(snapTarget([a], { px: 100 + SNAP_RADIUS_PX, py: 100 })).toBe('a');
    expect(snapTarget([a], { px: 100 + SNAP_RADIUS_PX + 0.001, py: 100 })).toBeNull();
  });
  it('escolhe o mais próximo; empate pelo menor t, depois x e cota', () => {
    const b = cand('b', 110, 100);
    expect(snapTarget([a, b], { px: 108, py: 100 })).toBe('b');
    const t1 = cand('t1', 90, 100, 20);
    const t2 = cand('t2', 110, 100, 30);
    expect(snapTarget([t2, t1], { px: 100, py: 100 })).toBe('t1');
    const x1 = cand('x1', 90, 100, 30, 1);
    const x2 = cand('x2', 110, 100, 30, 2);
    expect(snapTarget([x2, x1], { px: 100, py: 100 })).toBe('x1');
    const c1 = cand('c1', 90, 100, 30, 1, 1);
    const c2 = cand('c2', 110, 100, 30, 1, 2);
    expect(snapTarget([c2, c1], { px: 100, py: 100 })).toBe('c1');
  });
  it('histerese: mantém o encaixado até 1,25 × raio, salvo outro mais perto', () => {
    const far = SNAP_RADIUS_PX * 1.25;
    expect(snapTarget([a], { px: 100 + far, py: 100 }, 'a')).toBe('a');
    expect(snapTarget([a], { px: 100 + far + 0.001, py: 100 }, 'a')).toBeNull();
    const b = cand('b', 130, 100);
    expect(snapTarget([a, b], { px: 120, py: 100 }, 'a')).toBe('b');
    expect(snapTarget([a, b], { px: 110, py: 100 }, 'a')).toBe('a');
  });
  it('lista vazia e entradas não finitas', () => {
    expect(snapTarget([], { px: 0, py: 0 })).toBeNull();
    expect(snapTarget([a], { px: NaN, py: 100 })).toBeNull();
    expect(snapTarget([a], { px: Infinity, py: 100 })).toBeNull();
    expect(snapTarget([cand('n', NaN, 100)], { px: 100, py: 100 })).toBeNull();
    expect(snapTarget([a], { px: 100, py: 100 }, null, NaN)).toBeNull();
  });
});

describe('neighborPoint', () => {
  const pts = [
    { key: 'c', xMm: 0, yMm: 0 },
    { key: 'r', xMm: 10, yMm: 1 },
    { key: 'r2', xMm: 20, yMm: 0 },
    { key: 'u', xMm: 1, yMm: 10 },
    { key: 'l', xMm: -10, yMm: 0 },
    { key: 'd', xMm: 0, yMm: -10 },
  ];
  it('vai ao vizinho nas 4 direções', () => {
    expect(neighborPoint(pts, 'c', 'right')).toBe('r');
    expect(neighborPoint(pts, 'c', 'left')).toBe('l');
    expect(neighborPoint(pts, 'c', 'up')).toBe('u');
    expect(neighborPoint(pts, 'c', 'down')).toBe('d');
  });
  it('sem vizinho, sem origem ou origem desconhecida: null', () => {
    expect(neighborPoint(pts, 'r2', 'right')).toBeNull();
    expect(neighborPoint(pts, null, 'right')).toBeNull();
    expect(neighborPoint(pts, 'zz', 'up')).toBeNull();
  });
});

describe('decisionPoints', () => {
  const p = syntheticProject({ id: 'p', now: new Date('2026-01-01T00:00:00Z') });
  const f = p.fachadas[0]!;
  const profile = exampleProfile();
  const all = measuredPoints(f, profile);

  it('um item por ponto medido, com t + Δ e 3 salientes e 3 reentrâncias', () => {
    const d = decisionPoints(f, profile, { deltaMm: 4, extremesBase: null });
    expect(d).toHaveLength(all.length);
    const first = d[0]!;
    expect(first.plannedMm).toBe(first.point.tMm + 4);
    expect(d.filter((x) => x.extreme?.kind === 'protruding')).toHaveLength(3);
    expect(d.filter((x) => x.extreme?.kind === 'deep')).toHaveLength(3);
    expect(d.some((x) => x.critical)).toBe(false);
  });

  it('o crítico segue t + Δ (vira e_min − corte ao aplicar o Δ) e a ordem dos extremos é a da menor espessura', () => {
    const target = all[0]!;
    const d = decisionPoints(f, profile, {
      deltaMm: 0,
      extremesBase: null,
      critical: {
        arameId: target.arameId,
        pavimentoId: target.pavimentoId,
        base: target.base,
        cortesMm: 3,
        espessuraMinimaMm: 20,
      },
    });
    const c = d.find((x) => x.critical)!;
    expect(c.key).toBe(decisionKey(target));
    expect(c.plannedMm).toBe(target.tMm);
    const prot = d
      .filter((x) => x.extreme?.kind === 'protruding')
      .sort((a, b) => a.extreme!.order - b.extreme!.order);
    expect(prot[0]!.point.tMm).toBeLessThanOrEqual(prot[1]!.point.tMm);
  });

  it('crítico que aponta para ponto removido é ignorado', () => {
    const d = decisionPoints(f, profile, {
      deltaMm: 0,
      extremesBase: null,
      critical: { arameId: 'x', pavimentoId: 'y', base: 'z', cortesMm: 0, espessuraMinimaMm: 20 },
    });
    expect(d.some((x) => x.critical)).toBe(false);
  });

  it('ajuste por pavimento entra no valor', () => {
    const d = decisionPoints(f, profile, {
      deltaMm: 0,
      extremesBase: null,
      floorAdjustMm: () => 2,
    });
    expect(d[0]!.plannedMm).toBe(d[0]!.point.tMm + 2);
  });
});

describe('cenário com ponto crítico', () => {
  it('salva, reabre e continua válido; referência órfã não invalida', () => {
    const p = syntheticProject({ id: 'p', now: new Date('2026-01-01T00:00:00Z') });
    const f = p.fachadas[0]!;
    const withCrit = {
      ...p,
      cenarios: [
        {
          id: 's1',
          nome: 'C',
          observacao: '',
          origem: 'levantamento' as const,
          fachadas: [
            {
              fachadaId: f.id,
              deltaMm: 4,
              deltasPavimento: [],
              areas: [],
              pontoCritico: {
                arameId: 'a',
                pavimentoId: 'b',
                base: 'c',
                cortesMm: 2,
                espessuraMinimaMm: 20,
              },
            },
          ],
        },
      ],
    };
    const round = projectSchema.parse(JSON.parse(JSON.stringify(withCrit)));
    expect(round.cenarios[0]!.fachadas[0]!.pontoCritico?.espessuraMinimaMm).toBe(20);
    const bad = JSON.parse(JSON.stringify(withCrit));
    bad.cenarios[0].fachadas[0].pontoCritico.cortesMm = -1;
    expect(projectSchema.safeParse(bad).success).toBe(false);
    bad.cenarios[0].fachadas[0].pontoCritico = {
      ...withCrit.cenarios[0]!.fachadas[0]!.pontoCritico,
      extra: 1,
    };
    expect(projectSchema.safeParse(bad).success).toBe(false);
  });
});
