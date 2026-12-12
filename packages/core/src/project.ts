/**
 * Operações puras sobre o projeto: criam cópias, nunca alteram o original. Os ids vêm de quem
 * chama (no app, `crypto.randomUUID()`; nos dados sintéticos, o gerador com semente).
 */
import { facadeHeightMm, type Facade, type Floor, type Project } from './model';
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

export function newFacade(input: { id: string; nome: string; larguraMm: number }): Facade {
  return {
    id: input.id,
    nome: input.nome.trim(),
    larguraMm: input.larguraMm,
    partidaMm: null,
    pavimentos: [],
    arames: [],
    pontos: [],
    vaos: [],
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

export function removeFacade(p: Project, facadeId: string, now: Date): Project {
  return touch({ ...p, fachadas: p.fachadas.filter((f) => f.id !== facadeId) }, now);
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

/** Remove o pavimento e os pontos medidos nele. */
export function removeFloor(f: Facade, floorId: string): Facade {
  return {
    ...f,
    pavimentos: f.pavimentos.filter((p) => p.id !== floorId),
    pontos: f.pontos.filter((pt) => pt.pavimentoId !== floorId),
  };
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
    s.pontos += f.pontos.length;
    s.pontosMedidos += f.pontos.filter((pt) => pt.medidaMm !== null).length;
    s.vaos += f.vaos.length;
  }
  return s;
}

/** Valor de partida em uso na fachada: o dela ou o padrão do perfil. */
export function startOffsetMm(f: Pick<Facade, 'partidaMm'>, profile: Profile): number {
  return f.partidaMm ?? profile.partida.padraoMm;
}
