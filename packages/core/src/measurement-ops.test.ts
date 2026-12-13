import { describe, expect, it } from 'vitest';
import {
  addMeasurementPoint,
  defineLegacyHeight,
  measuredCount,
  removeMeasurementPoint,
  renameMeasurementPoint,
  setPointHeight,
} from './measurement-ops';
import { legacyPoints } from './measurement-points';
import type { Facade } from './model';
import { newFacade } from './project';

const pm = (id: string, nome: string, alturaMm: number | null) => ({ id, nome, alturaMm });
const fac = (over: Partial<Facade> = {}): Facade => ({
  ...newFacade({
    id: 'f',
    nome: 'F',
    larguraMm: 1000,
    pontosMedicao: [pm('a', 'Alvenaria', 1400), pm('c', 'Concreto', 2500)],
  }),
  pontos: [
    { arameId: 'w', pavimentoId: 'p', base: 'a', medidaMm: 180, data: null, observacao: '' },
    { arameId: 'w', pavimentoId: 'p', base: 'c', medidaMm: 190, data: null, observacao: '' },
    { arameId: 'x', pavimentoId: 'p', base: 'c', medidaMm: null, data: null, observacao: '' },
  ],
  ...over,
});

describe('edição dos pontos de medição', () => {
  it('acrescenta até 8 pontos; o 9º é recusado; nome e cota repetidos são recusados', () => {
    let f = fac();
    for (let i = 0; i < 6; i++) {
      const r = addMeasurementPoint(f, { id: `n${i}`, nome: `P${i}`, alturaMm: 100 + i });
      expect(r.ok).toBe(true);
      if (r.ok) f = r.facade;
    }
    expect(f.pontosMedicao).toHaveLength(8);
    expect(addMeasurementPoint(f, { id: 'z', nome: 'Z', alturaMm: 999 }).ok).toBe(false);
    const g = fac();
    expect(addMeasurementPoint(g, { id: 'z', nome: ' Alvenaria ', alturaMm: 999 }).ok).toBe(false);
    expect(addMeasurementPoint(g, { id: 'z', nome: 'Z', alturaMm: 1400 }).ok).toBe(false);
    expect(addMeasurementPoint(g, { id: 'z', nome: 'Z', alturaMm: 0 }).ok).toBe(false);
    expect(addMeasurementPoint(g, { id: 'z', nome: 'a'.repeat(41), alturaMm: 5 }).ok).toBe(false);
    expect(addMeasurementPoint(g, { id: 'z', nome: 'a'.repeat(40), alturaMm: 5 }).ok).toBe(true);
    expect(addMeasurementPoint(g, { id: 'z', nome: 'a\nb', alturaMm: 5 }).ok).toBe(false);
  });

  it('renomear não muda a chave das medidas; renomear para o próprio nome vale', () => {
    const r = renameMeasurementPoint(fac(), 'a', 'Parede');
    expect(r.ok && r.facade.pontos.map((p) => p.base)).toEqual(['a', 'c', 'c']);
    expect(renameMeasurementPoint(fac(), 'a', 'Alvenaria').ok).toBe(true);
    expect(renameMeasurementPoint(fac(), 'a', 'Concreto').ok).toBe(false);
  });

  it('mudar a cota mantém as medidas', () => {
    const r = setPointHeight(fac(), 'a', 1500);
    expect(r.ok && r.facade.pontos).toHaveLength(3);
    expect(setPointHeight(fac(), 'a', 2500).ok).toBe(false);
    expect(setPointHeight(fac(), 'zz', 10).ok).toBe(false);
  });

  it('remover apaga só as medidas do ponto; o último ponto não sai', () => {
    expect(measuredCount(fac(), 'c')).toBe(1);
    const r = removeMeasurementPoint(fac(), 'c');
    expect(r.ok && r.facade.pontos.map((p) => p.base)).toEqual(['a']);
    const only = fac({ pontosMedicao: [pm('a', 'A', 1400)] });
    expect(removeMeasurementPoint(only, 'a').ok).toBe(false);
  });

  it('projeto antigo: define a cota da alvenaria e remove a estrutura', () => {
    const legacy = fac({
      pontosMedicao: [...legacyPoints(), pm('estrutura', 'Estrutura', null)],
      pontos: [
        {
          arameId: 'w',
          pavimentoId: 'p',
          base: 'alvenaria',
          medidaMm: 1,
          data: null,
          observacao: '',
        },
        {
          arameId: 'w',
          pavimentoId: 'p',
          base: 'estrutura',
          medidaMm: 2,
          data: null,
          observacao: '',
        },
      ],
    });
    expect(addMeasurementPoint(legacy, { id: 'n', nome: 'N', alturaMm: 10 }).ok).toBe(false);
    const r = defineLegacyHeight(legacy, 1400);
    expect(r.ok && r.facade.pontosMedicao).toEqual([pm('alvenaria', 'Alvenaria', 1400)]);
    expect(r.ok && r.facade.pontos).toHaveLength(1);
    expect(defineLegacyHeight(fac(), 1400).ok).toBe(false);
    expect(defineLegacyHeight(legacy, 0).ok).toBe(false);
  });
});
