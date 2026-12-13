import { describe, expect, it } from 'vitest';
import { projectSchema } from './model';
import { exampleProfile } from './profile';
import {
  appendFloor,
  copyFacade,
  newFacade,
  newProject,
  putFacade,
  putFloor,
  removeFacade,
  removeFloor,
  renameProject,
  restackFloors,
  setProfile,
  sortedFloors,
  startOffsetMm,
  summarize,
  uniqueName,
} from './project';
import { syntheticProject } from './samples/synthetic';

const T0 = new Date('2026-11-22T15:00:00Z');
const T1 = new Date('2026-11-22T16:00:00Z');

describe('operações sobre o projeto', () => {
  it('projeto novo é válido, com o perfil de exemplo e datas iguais', () => {
    const p = newProject({ id: 'p1', nome: '  Torre A  ', now: T0 });
    expect(projectSchema.safeParse(p).success).toBe(true);
    expect(p.nome).toBe('Torre A');
    expect(p.criadoEm).toBe(p.atualizadoEm);
    expect(p.perfil).toEqual(exampleProfile());
  });

  it('pavimentos novos empilham a partir da cota 0', () => {
    let f = newFacade({ id: 'f1', nome: 'Norte', larguraMm: 12_000 });
    f = appendFloor(f, { id: 'p1', nome: 'Térreo', alturaMm: 3_600 });
    f = appendFloor(f, { id: 'p2', nome: '1º', alturaMm: 2_900 });
    expect(f.pavimentos.map((p) => p.cotaMm)).toEqual([0, 3_600]);
  });

  it('incluir, trocar e remover fachada atualiza a data de alteração', () => {
    const p0 = newProject({ id: 'p1', nome: 'Torre', now: T0 });
    const f = newFacade({ id: 'f1', nome: 'Norte', larguraMm: 12_000 });
    const p1 = putFacade(p0, f, T1);
    expect(p1.fachadas).toHaveLength(1);
    expect(p1.atualizadoEm).toBe(T1.toISOString());
    expect(p0.fachadas).toHaveLength(0); // original intacto
    const p2 = putFacade(p1, { ...f, nome: 'Norte (A)' }, T1);
    expect(p2.fachadas.map((x) => x.nome)).toEqual(['Norte (A)']);
    expect(removeFacade(p2, 'f1', T1).fachadas).toHaveLength(0);
  });

  it('remover pavimento leva junto os pontos medidos nele', () => {
    const sp = syntheticProject({ id: 'x', now: T0 });
    const f = sp.fachadas[0]!;
    const floorId = f.pavimentos[0]!.id;
    const after = removeFloor(f, floorId);
    expect(after.pavimentos.some((p) => p.id === floorId)).toBe(false);
    expect(after.pontos.some((pt) => pt.pavimentoId === floorId)).toBe(false);
    expect(after.pontos.length).toBe(f.pontos.length - f.arames.length);
  });

  it('putFloor troca só o pavimento indicado; sortedFloors ordena por cota', () => {
    let f = newFacade({ id: 'f1', nome: 'Norte', larguraMm: 12_000 });
    f = appendFloor(f, { id: 'p1', nome: 'Térreo', alturaMm: 3_000 });
    f = appendFloor(f, { id: 'p2', nome: '1º', alturaMm: 3_000 });
    f = putFloor(f, { id: 'p1', nome: 'Térreo', cotaMm: 6_000, alturaMm: 3_000 });
    expect(sortedFloors(f).map((p) => p.id)).toEqual(['p2', 'p1']);
  });

  it('reempilhar: mudar a altura desloca os de cima; remover não deixa buraco', () => {
    let f = newFacade({ id: 'f1', nome: 'Norte', larguraMm: 12_000 });
    for (const id of ['p1', 'p2', 'p3']) f = appendFloor(f, { id, nome: id, alturaMm: 3_000 });
    f = restackFloors(putFloor(f, { id: 'p1', nome: 'p1', cotaMm: 0, alturaMm: 3_600 }));
    expect(f.pavimentos.map((p) => p.cotaMm)).toEqual([0, 3_600, 6_600]);
    f = restackFloors(removeFloor(f, 'p2'));
    expect(f.pavimentos.map((p) => [p.id, p.cotaMm])).toEqual([
      ['p1', 0],
      ['p3', 3_600],
    ]);
    expect(restackFloors(newFacade({ id: 'f', nome: 'x', larguraMm: 1 })).pavimentos).toEqual([]);
  });

  it('renomear e trocar o perfil', () => {
    const p = newProject({ id: 'p1', nome: 'Torre', now: T0 });
    expect(renameProject(p, ' Torre B ', T1).nome).toBe('Torre B');
    const perfil = { ...exampleProfile(), nome: 'Outro' };
    expect(setProfile(p, perfil, T1).perfil.nome).toBe('Outro');
  });

  it('nome único para cópias: sufixo crescente e limite de tamanho', () => {
    expect(uniqueName('Torre', [])).toBe('Torre');
    expect(uniqueName('Torre', ['Torre'])).toBe('Torre (cópia)');
    expect(uniqueName(' Torre ', ['Torre', 'Torre (cópia)'])).toBe('Torre (cópia 2)');
    const long = 'x'.repeat(120);
    const copy = uniqueName(long, [long]);
    expect(copy).toHaveLength(120);
    expect(copy.endsWith(' (cópia)')).toBe(true);
  });

  it('copiar fachada: estrutura com ids novos, sem medidas nem áreas', () => {
    const p = syntheticProject({ id: 'x', now: T0 });
    const src = p.fachadas[0]!;
    let n = 0;
    const copy = copyFacade(src, { id: 'nova', nome: '  Cópia  ', newId: () => `n${++n}` });
    expect(copy.id).toBe('nova');
    expect(copy.nome).toBe('Cópia');
    expect(copy.larguraMm).toBe(src.larguraMm);
    expect(copy.partidaMm).toBe(src.partidaMm);
    expect(copy.pavimentos.map((f) => [f.nome, f.cotaMm, f.alturaMm])).toEqual(
      src.pavimentos.map((f) => [f.nome, f.cotaMm, f.alturaMm]),
    );
    expect(copy.arames.map((a) => [a.rotulo, a.xMm])).toEqual(
      src.arames.map((a) => [a.rotulo, a.xMm]),
    );
    expect(copy.pontosMedicao).toEqual(src.pontosMedicao);
    expect(copy.pontos).toEqual([]);
    expect(copy.areas).toEqual([]);
    const ids = [...copy.pavimentos, ...copy.arames, ...copy.vaos, ...copy.zonasTela].map(
      (i) => i.id,
    );
    const old = new Set(
      [...src.pavimentos, ...src.arames, ...src.vaos, ...src.zonasTela].map((i) => i.id),
    );
    expect(ids.every((i) => !old.has(i))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    const full = putFacade(p, copy, T1);
    expect(projectSchema.safeParse(full).success).toBe(true);
  });

  it('copiar fachada com medidas: refaz as referências e não altera o original', () => {
    const p = syntheticProject({ id: 'x', now: T0 });
    const src = p.fachadas[0]!;
    const before = JSON.stringify(src);
    let n = 0;
    const copy = copyFacade(src, {
      id: 'nova',
      nome: 'C',
      newId: () => `n${++n}`,
      comMedidas: true,
    });
    expect(copy.pontos).toHaveLength(src.pontos.length);
    expect(copy.pontos.map((pt) => pt.medidaMm)).toEqual(src.pontos.map((pt) => pt.medidaMm));
    expect(copy.areas).toHaveLength(src.areas.length);
    expect(projectSchema.safeParse(putFacade(p, copy, T1)).success).toBe(true);
    copy.pavimentos[0]!.nome = 'alterado';
    const vertex = copy.vaos[0]?.poligono[0];
    if (vertex) vertex.xMm = -1;
    expect(JSON.stringify(src)).toBe(before);
  });

  it('valor de partida: o da fachada ou o padrão do perfil', () => {
    const perfil = exampleProfile();
    expect(startOffsetMm({ partidaMm: null }, perfil)).toBe(150);
    expect(startOffsetMm({ partidaMm: 160 }, perfil)).toBe(160);
  });

  it('resumo conta fachadas, pavimentos, arames, pontos e medidos', () => {
    const s = summarize(syntheticProject({ id: 'x', now: T0 }));
    expect(s.fachadas).toBe(4);
    expect(s.pavimentos).toBe(48);
    expect(s.pontos).toBe(s.arames * 12);
    expect(s.pontosMedidos).toBeLessThan(s.pontos);
    expect(s.pontosMedidos).toBeGreaterThan(s.pontos * 0.9);
  });
});
