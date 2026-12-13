/**
 * Operações puras sobre o projeto: criam cópias, nunca alteram o original. Os ids vêm de quem
 * chama (no app, `crypto.randomUUID()`; nos dados sintéticos, o gerador com semente).
 */
import { legacyPoints, surveyPointsFor } from './measurement-points';
import {
  facadeHeightMm,
  type Facade,
  type Floor,
  type Project,
  type Scenario,
  type Wire,
} from './model';
import { exampleProfile, type Profile } from './profile';

export function newProject(input: { id: string; nome: string; now: Date }): Project {
  const at = input.now.toISOString();
  return {
    id: input.id,
    nome: input.nome.trim(),
    criadoEm: at,
    atualizadoEm: at,
    perfil: exampleProfile(),
    fachadas: [],
    cenarios: [],
  };
}

export function newFacade(input: {
  id: string;
  nome: string;
  larguraMm: number;
  /** Pontos de medição (ADR 0021); sem eles, o ponto único legado (centro do pavimento). */
  pontosMedicao?: Facade['pontosMedicao'] | undefined;
}): Facade {
  return {
    id: input.id,
    nome: input.nome.trim(),
    larguraMm: input.larguraMm,
    partidaMm: null,
    pontosMedicao: input.pontosMedicao ?? legacyPoints(),
    pavimentos: [],
    arames: [],
    pontos: [],
    vaos: [],
    juntasVerticaisMm: [],
    zonasTela: [],
    areas: [],
  };
}

export interface CopyFacadeInput {
  id: string;
  nome: string;
  /** Gera ids novos (pavimentos, arames, vãos…); o original nunca é compartilhado. */
  newId: () => string;
  /** Leva também as medidas e as áreas de decisão; sem isto, só a estrutura (cadastro). */
  comMedidas?: boolean;
}

/**
 * Copia uma fachada para acelerar o cadastro de outra parecida (ADR 0024). Leva largura, valor de
 * partida, pontos de medição, pavimentos, arames, vãos, juntas e zonas de tela, tudo com ids novos.
 * Medidas e áreas de decisão só vão se `comMedidas`; elas dependem do levantamento de cada fachada.
 */
export function copyFacade(source: Facade, input: CopyFacadeInput): Facade {
  const { newId } = input;
  const floorIds = new Map(source.pavimentos.map((p) => [p.id, newId()]));
  const wireIds = new Map(source.arames.map((a) => [a.id, newId()]));
  const withId = <T extends { id: string }>(item: T): T => ({ ...item, id: newId() });
  const polygon = <T extends { id: string; poligono: { xMm: number; yMm: number }[] }>(
    item: T,
  ): T => ({
    ...withId(item),
    poligono: item.poligono.map((v) => ({ ...v })),
  });
  return {
    id: input.id,
    nome: input.nome.trim(),
    larguraMm: source.larguraMm,
    partidaMm: source.partidaMm,
    pontosMedicao: source.pontosMedicao.map((m) => ({ ...m })),
    pavimentos: source.pavimentos.map((p) => ({ ...p, id: floorIds.get(p.id)! })),
    arames: source.arames.map((a) => ({ ...a, id: wireIds.get(a.id)! })),
    pontos: input.comMedidas
      ? source.pontos.map((pt) => ({
          ...pt,
          arameId: wireIds.get(pt.arameId)!,
          pavimentoId: floorIds.get(pt.pavimentoId)!,
        }))
      : [],
    vaos: source.vaos.map(polygon),
    juntasVerticaisMm: [...source.juntasVerticaisMm],
    zonasTela: source.zonasTela.map(polygon),
    areas: input.comMedidas ? source.areas.map(polygon) : [],
  };
}

const touch = (p: Project, now: Date): Project => ({ ...p, atualizadoEm: now.toISOString() });

export function renameProject(p: Project, nome: string, now: Date): Project {
  return touch({ ...p, nome: nome.trim() }, now);
}

export function setProfile(p: Project, perfil: Profile, now: Date): Project {
  return touch({ ...p, perfil }, now);
}

export function putFacade(p: Project, facade: Facade, now: Date): Project {
  const exists = p.fachadas.some((f) => f.id === facade.id);
  const fachadas = exists
    ? p.fachadas.map((f) => (f.id === facade.id ? facade : f))
    : [...p.fachadas, facade];
  return touch({ ...p, fachadas }, now);
}

/** Grava um cenário (novo ou existente). */
export function putScenario(p: Project, sc: Scenario, now: Date): Project {
  const exists = p.cenarios.some((c) => c.id === sc.id);
  const cenarios = exists ? p.cenarios.map((c) => (c.id === sc.id ? sc : c)) : [...p.cenarios, sc];
  return touch({ ...p, cenarios }, now);
}

export function removeScenario(p: Project, scenarioId: string, now: Date): Project {
  return touch({ ...p, cenarios: p.cenarios.filter((c) => c.id !== scenarioId) }, now);
}

export function removeFacade(p: Project, facadeId: string, now: Date): Project {
  const cenarios = p.cenarios.map((c) => ({
    ...c,
    fachadas: c.fachadas.filter((e) => e.fachadaId !== facadeId),
  }));
  return touch({ ...p, fachadas: p.fachadas.filter((f) => f.id !== facadeId), cenarios }, now);
}

/** Pavimentos em ordem de cota (de baixo para cima). */
export function sortedFloors(f: Pick<Facade, 'pavimentos'>): Floor[] {
  return [...f.pavimentos].sort((a, b) => a.cotaMm - b.cotaMm);
}

/** Novo pavimento logo acima do mais alto (cota 0 se for o primeiro). */
export function appendFloor(
  f: Facade,
  input: { id: string; nome: string; alturaMm: number },
): Facade {
  const floor: Floor = {
    id: input.id,
    nome: input.nome.trim(),
    cotaMm: facadeHeightMm(f),
    alturaMm: input.alturaMm,
  };
  return { ...f, pavimentos: [...f.pavimentos, floor] };
}

export function putFloor(f: Facade, floor: Floor): Facade {
  return { ...f, pavimentos: f.pavimentos.map((p) => (p.id === floor.id ? floor : p)) };
}

/**
 * Reempilha os pavimentos na ordem de cota: o mais baixo mantém a cota e cada um começa no topo
 * do anterior. Usado depois de mudar uma altura ou remover um pavimento do cadastro.
 */
export function restackFloors(f: Facade): Facade {
  const sorted = sortedFloors(f);
  let top = sorted[0]?.cotaMm ?? 0;
  const cota = new Map<string, number>();
  for (const p of sorted) {
    cota.set(p.id, top);
    top += p.alturaMm;
  }
  return { ...f, pavimentos: f.pavimentos.map((p) => ({ ...p, cotaMm: cota.get(p.id)! })) };
}

/** Arames em ordem de posição, da esquerda para a direita (rótulo desempata). */
export function sortedWires(f: Pick<Facade, 'arames'>): Wire[] {
  return [...f.arames].sort((a, b) => a.xMm - b.xMm || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
}

/** Acrescenta um arame (sem travar; o travamento é da proposta automática, Fase 4). */
export function appendWire(f: Facade, input: { id: string; rotulo: string; xMm: number }): Facade {
  return { ...f, arames: [...f.arames, { ...input, travado: false }] };
}

export function putWire(f: Facade, wire: Wire): Facade {
  return { ...f, arames: f.arames.map((a) => (a.id === wire.id ? wire : a)) };
}

/** Remove o arame e os pontos medidos nele. */
export function removeWire(f: Facade, wireId: string): Facade {
  return {
    ...f,
    arames: f.arames.filter((a) => a.id !== wireId),
    pontos: f.pontos.filter((pt) => pt.arameId !== wireId),
  };
}

/** Rótulo sugerido para um arame novo: `A1`, `A2`… o primeiro que não existe. */
export function nextWireLabel(f: Pick<Facade, 'arames'>): string {
  const used = new Set(f.arames.map((a) => a.rotulo));
  let i = 1;
  while (used.has(`A${i}`)) i++;
  return `A${i}`;
}

/** Remove o pavimento e os pontos medidos nele. */
export function removeFloor(f: Facade, floorId: string): Facade {
  return {
    ...f,
    pavimentos: f.pavimentos.filter((p) => p.id !== floorId),
    pontos: f.pontos.filter((pt) => pt.pavimentoId !== floorId),
  };
}

/**
 * Nome que não repete nenhum dos existentes: `Torre`, `Torre (cópia)`, `Torre (cópia 2)`…
 * Respeita o limite de tamanho do nome cortando a base, nunca o sufixo.
 */
export function uniqueName(nome: string, existing: readonly string[], max = 120): string {
  const taken = new Set(existing.map((n) => n.trim()));
  const base = nome.trim();
  if (!taken.has(base)) return base;
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? ' (cópia)' : ` (cópia ${i})`;
    const candidate = `${base.slice(0, max - suffix.length).trimEnd()}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export interface ProjectSummary {
  fachadas: number;
  pavimentos: number;
  arames: number;
  pontos: number;
  pontosMedidos: number;
  vaos: number;
}

export function summarize(p: Pick<Project, 'fachadas'>): ProjectSummary {
  const s: ProjectSummary = {
    fachadas: p.fachadas.length,
    pavimentos: 0,
    arames: 0,
    pontos: 0,
    pontosMedidos: 0,
    vaos: 0,
  };
  for (const f of p.fachadas) {
    s.pavimentos += f.pavimentos.length;
    s.arames += f.arames.length;
    // Ponto = arame × pavimento × ponto de medição aplicável: existe mesmo antes de ter medida (ADR 0004).
    for (const fl of f.pavimentos) {
      s.pontos += f.arames.length * surveyPointsFor(f.pontosMedicao, fl).length;
    }
    s.pontosMedidos += f.pontos.filter((pt) => pt.medidaMm !== null).length;
    s.vaos += f.vaos.length;
  }
  return s;
}

/** Valor de partida em uso na fachada: o dela ou o padrão do perfil. */
export function startOffsetMm(f: Pick<Facade, 'partidaMm'>, profile: Profile): number {
  return f.partidaMm ?? profile.partida.padraoMm;
}
