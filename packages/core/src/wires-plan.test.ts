import { describe, expect, it } from 'vitest';
import { newFacade } from './project';
import { applyWirePlan, planWires, proposeWires, type WireProposalInput } from './wires-plan';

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
