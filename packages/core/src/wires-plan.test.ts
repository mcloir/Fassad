import { describe, expect, it } from 'vitest';
import { newFacade } from './project';
import type { Facade } from './model';
import {
  applyWirePlan,
  planWireDistances,
  planWires,
  proposeWires,
  type WireProposalInput,
} from './wires-plan';
import { legacyPoints } from './measurement-points';

const input = (over: Partial<WireProposalInput> = {}): WireProposalInput => ({
  larguraMm: 6000,
  vaos: [],
  juntasMm: [],
  travadosMm: [],
  distanciaMaxMm: 2000,
  ...over,
});
const xs = (i: WireProposalInput) => {
  const r = proposeWires(i);
  if (!r.ok) throw new Error(r.error);
  return r.arames.map((a) => a.xMm);
};
const rect = (x0: number, x1: number) => ({
  poligono: [
    { xMm: x0, yMm: 500 },
    { xMm: x1, yMm: 500 },
    { xMm: x1, yMm: 1500 },
    { xMm: x0, yMm: 1500 },
  ],
});

describe('proposta de arames', () => {
  it('bordas da fachada e intermediários sem passar do máximo', () => {
    expect(xs(input())).toEqual([0, 2000, 4000, 6000]);
    expect(xs(input({ larguraMm: 5000 }))).toEqual([0, 1666.667, 3333.333, 5000]);
  });

  it('distância igual ao máximo não pede intermediário; um milímetro a mais pede', () => {
    expect(xs(input({ larguraMm: 2000 }))).toEqual([0, 2000]);
    expect(xs(input({ larguraMm: 2001 }))).toEqual([0, 1000.5, 2001]);
  });

  it('bordas dos vãos e juntas são obrigatórias', () => {
    const r = xs(input({ larguraMm: 6000, vaos: [rect(1000, 1500)], juntasMm: [4500] }));
    expect(r).toEqual(expect.arrayContaining([0, 1000, 1500, 4500, 6000]));
    expect(r.every((x, i) => i === 0 || x - r[i - 1]! <= 2000)).toBe(true);
  });

  it('descarta o intermediário dentro de um vão quando a distância continua no máximo', () => {
    // vãos sobrepostos 1000..3000 e 2000..5000: o intermediário de 3000..5000 (4000) cairia no vão
    const r = proposeWires(input({ vaos: [rect(1000, 3000), rect(2000, 5000)] }));
    expect(r.ok && r.arames.map((a) => a.xMm)).toEqual([0, 1000, 2000, 3000, 5000, 6000]);
  });

  it('mantém o intermediário sobre o vão quando a regra de distância não deixa evitar', () => {
    const r = proposeWires(input({ larguraMm: 8000, vaos: [rect(1000, 7000)] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const inside = r.arames.filter((a) => a.sobreVao);
    expect(inside.length).toBeGreaterThan(0);
    expect(r.arames.every((a, i) => i === 0 || a.xMm - r.arames[i - 1]!.xMm <= 2000)).toBe(true);
  });

  it('vão que cobre a fachada inteira não duplica as bordas', () => {
    expect(xs(input({ larguraMm: 2000, vaos: [rect(0, 2000)] }))).toEqual([0, 2000]);
  });

  it('travado vence o obrigatório a menos de 50 mm', () => {
    const r = proposeWires(input({ juntasMm: [3000], travadosMm: [3040] }));
    expect(r.ok && r.arames.filter((a) => a.travado).map((a) => a.xMm)).toEqual([3040]);
    expect(r.ok && r.arames.some((a) => a.xMm === 3000)).toBe(false);
  });

  it('espaçamento minúsculo é recusado rápido, sem alocar', () => {
    const t0 = Date.now();
    expect(proposeWires(input({ larguraMm: 1_000_000, distanciaMaxMm: 0.001 })).ok).toBe(false);
    expect(Date.now() - t0).toBeLessThan(100);
  });

  it('recusa largura zero, distância inválida e proposta com arames demais', () => {
    expect(proposeWires(input({ larguraMm: 0 })).ok).toBe(false);
    expect(proposeWires(input({ distanciaMaxMm: 0 })).ok).toBe(false);
    expect(proposeWires(input({ larguraMm: 1_000_000, distanciaMaxMm: 100 })).ok).toBe(false);
  });
});

describe('plano de regeneração', () => {
  const facade = () => {
    const f = newFacade({ id: 'f', nome: 'F', larguraMm: 6000 });
    return {
      ...f,
      pavimentos: [{ id: 'p', nome: 'P', cotaMm: 0, alturaMm: 3000 }],
      arames: [
        { id: 'a', rotulo: 'A1', xMm: 0, travado: false },
        { id: 'b', rotulo: 'A2', xMm: 2500, travado: false },
        { id: 'c', rotulo: 'A3', xMm: 3500, travado: true },
      ],
      pontos: [
        {
          arameId: 'b',
          pavimentoId: 'p',
          base: 'alvenaria' as const,
          medidaMm: 160,
          data: null,
          observacao: '',
        },
        {
          arameId: 'a',
          pavimentoId: 'p',
          base: 'alvenaria' as const,
          medidaMm: 150,
          data: null,
          observacao: '',
        },
      ],
    };
  };

  it('mantém o existente na posição proposta, remove o sem correspondente e preserva o travado', () => {
    const plan = planWires(facade(), [
      { xMm: 0, sobreVao: false, travado: false },
      { xMm: 2000, sobreVao: false, travado: false },
      { xMm: 6000, sobreVao: false, travado: false },
    ]);
    expect(plan.manter.map((w) => w.id)).toEqual(['a', 'c']);
    expect(plan.acrescentar.map((p) => p.xMm)).toEqual([2000, 6000]);
    expect(plan.remover.map((w) => w.id)).toEqual(['b']);
    expect(plan.pontosPerdidos).toBe(1);
  });

  it('aplica: remove com as medidas, acrescenta com rótulo novo e não repete rótulo', () => {
    const f = facade();
    const plan = planWires(f, [
      { xMm: 0, sobreVao: false, travado: false },
      { xMm: 2000, sobreVao: false, travado: false },
    ]);
    let n = 0;
    const next = applyWirePlan(f, plan, () => `n${++n}`);
    expect(next.arames.map((w) => w.id)).toEqual(['a', 'c', 'n1']);
    expect(new Set(next.arames.map((w) => w.rotulo)).size).toBe(next.arames.length);
    // rótulos do padrão A1, A2… são renumerados da esquerda para a direita
    expect(next.arames.sort((a, b) => a.xMm - b.xMm).map((w) => w.rotulo)).toEqual([
      'A1',
      'A2',
      'A3',
    ]);
    expect(next.pontos.map((p) => p.arameId)).toEqual(['a']);
  });

  it('tolerância de 1 mm: 1 mm é o mesmo arame, 1,001 mm não', () => {
    const f = facade();
    const same = planWires(f, [{ xMm: 1, sobreVao: false, travado: false }]);
    expect(same.acrescentar).toHaveLength(0);
    const other = planWires(f, [{ xMm: 1.001, sobreVao: false, travado: false }]);
    expect(other.acrescentar).toHaveLength(1);
  });
});

describe('posição dos arames pelas distâncias (ADR 0010)', () => {
  const f = (over: Partial<Facade> = {}): Facade => ({
    id: 'f',
    nome: 'F',
    larguraMm: 10000,
    partidaMm: 150,
    pontosMedicao: legacyPoints(),
    pavimentos: [],
    arames: [
      { id: 'a', rotulo: 'A1', xMm: 0, travado: false },
      { id: 'b', rotulo: 'A2', xMm: 3000, travado: false },
      { id: 'c', rotulo: 'A3', xMm: 6000, travado: false },
    ],
    pontos: [],
    vaos: [],
    juntasVerticaisMm: [],
    zonasTela: [],
    areas: [],
    ...over,
  });
  const xs = (r: ReturnType<typeof planWireDistances>) =>
    r.ok ? r.facade.arames.map((a) => a.xMm) : r.error;

  it('soma as distâncias a partir do primeiro arame; ausente mantém o espaçamento do par', () => {
    expect(
      xs(
        planWireDistances(
          f(),
          new Map([
            ['b', 2950],
            ['c', 3100],
          ]),
          false,
        ),
      ),
    ).toEqual([0, 2950, 6050]);
    expect(xs(planWireDistances(f(), new Map([['b', 2950]]), false))).toEqual([0, 2950, 5950]);
    expect(xs(planWireDistances(f(), new Map(), false))).toEqual([0, 3000, 6000]);
  });

  it('recusa arame fora da largura (limite exato aceita), distância zero e arames na mesma posição', () => {
    expect(xs(planWireDistances(f(), new Map([['c', 7000]]), false))).toEqual([0, 3000, 10000]);
    expect(planWireDistances(f(), new Map([['c', 7001]]), false)).toMatchObject({ ok: false });
    expect(planWireDistances(f(), new Map([['b', 0]]), false)).toMatchObject({ ok: false });
    expect(planWireDistances(f(), new Map([['b', -5]]), false)).toMatchObject({ ok: false });
  });

  it('arame travado só se move com confirmação explícita', () => {
    const locked = f({
      arames: f().arames.map((a) => (a.id === 'b' ? { ...a, travado: true } : a)),
    });
    const blocked = planWireDistances(locked, new Map([['b', 2900]]), false);
    expect(xs(blocked)).toEqual([0, 3000, 6000]);
    expect(blocked.ok && blocked.plan.lockedMoves).toBe(1);
    const allowed = planWireDistances(locked, new Map([['b', 2900]]), true);
    expect(xs(allowed)).toEqual([0, 2900, 5900]);
  });

  it('ruído de ponto flutuante não conta como movimento (nem de arame travado)', () => {
    const odd = f({
      arames: [
        { id: 'a', rotulo: 'A1', xMm: 0.1, travado: false },
        { id: 'b', rotulo: 'A2', xMm: 0.3, travado: true },
        { id: 'c', rotulo: 'A3', xMm: 3000.3, travado: false },
      ],
    });
    const r = planWireDistances(odd, new Map([['c', 3000]]), true);
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.moves.map((m) => m.toMm)).toEqual([0.1, 0.3, 3000.3]);
    expect(r.plan.lockedMoves).toBe(0);
  });
});
