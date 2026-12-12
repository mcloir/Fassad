/**
 * Projeto SINTÉTICO para testes, evidências e demonstração (ADR 0003). Edifício fictício, sem
 * relação com obra real: 4 fachadas, 12 pavimentos, janelas e medidas com ressaltos e
 * reentrâncias plausíveis. Determinístico: a mesma semente gera sempre o mesmo projeto.
 */
import type { Base, Facade, Floor, Opening, Point, Project, Wire } from '../model';
import { exampleProfile } from '../profile';

/** Gerador pseudoaleatório pequeno e determinístico (mulberry32). Nunca use para ids reais. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SYNTHETIC_SEED = 20261122;

const FACADES = [
  { code: 'N', nome: 'Norte', larguraMm: 24_000, partidaMm: null },
  { code: 'S', nome: 'Sul', larguraMm: 24_000, partidaMm: null },
  { code: 'L', nome: 'Leste', larguraMm: 16_000, partidaMm: 160 },
  { code: 'O', nome: 'Oeste', larguraMm: 16_000, partidaMm: null },
] as const;

const FLOORS = 12;
const GROUND_HEIGHT_MM = 3_600;
const TYPICAL_HEIGHT_MM = 2_900;
/** Espaçamento máximo entre arames no exemplo (igual ao das taliscas do perfil de exemplo). */
const MAX_WIRE_SPACING_MM = 2_000;

const pad = (n: number, width: number) => String(n).padStart(width, '0');
const round = (v: number, step: number) => Math.round(v / step) * step;

function floors(prefix: string): Floor[] {
  const out: Floor[] = [];
  let cota = 0;
  for (let i = 0; i < FLOORS; i++) {
    const alturaMm = i === 0 ? GROUND_HEIGHT_MM : TYPICAL_HEIGHT_MM;
    out.push({
      id: `${prefix}-p${pad(i + 1, 2)}`,
      nome: i === 0 ? 'Térreo' : `${i}º pavimento`,
      cotaMm: cota,
      alturaMm,
    });
    cota += alturaMm;
  }
  return out;
}

function wires(prefix: string, code: string, width: number): Wire[] {
  const gaps = Math.ceil(width / MAX_WIRE_SPACING_MM);
  return Array.from({ length: gaps + 1 }, (_, i) => ({
    id: `${prefix}-a${pad(i + 1, 2)}`,
    rotulo: `${code}${i + 1}`,
    xMm: round((width * i) / gaps, 1),
    travado: false,
  }));
}

/** Janelas de 1,20 × 1,40 m em vãos alternados entre arames, do 1º pavimento para cima. */
function openings(prefix: string, ws: Wire[], fs: Floor[]): Opening[] {
  const out: Opening[] = [];
  for (const floor of fs.slice(1)) {
    for (let g = 0; g + 1 < ws.length; g += 2) {
      const mid = (ws[g]!.xMm + ws[g + 1]!.xMm) / 2;
      const y0 = floor.cotaMm + 1_000;
      out.push({
        id: `${prefix}-v${pad(out.length + 1, 3)}`,
        nome: `Janela ${out.length + 1}`,
        poligono: [
          { xMm: mid - 600, yMm: y0 },
          { xMm: mid + 600, yMm: y0 },
          { xMm: mid + 600, yMm: y0 + 1_400 },
          { xMm: mid - 600, yMm: y0 + 1_400 },
        ],
      });
    }
  }
  return out;
}

/**
 * Espessura "real" sintética no ponto: base de 35 mm, ondulação suave da fachada (prumo
 * irregular), um ressalto (corte) e uma reentrância (camadas com tela; no pico, fora do
 * admissível), a estrutura um pouco mais saliente que a alvenaria e ruído de leitura.
 */
function syntheticThickness(u: number, v: number, base: Base, phase: number, rnd: () => number) {
  const wave = 9 * Math.sin(2 * Math.PI * (u + phase)) + 7 * Math.cos(Math.PI * (v * 1.5 + phase));
  const bump = -28 * Math.exp(-((u - 0.25) ** 2 + (v - 0.7) ** 2) / 0.01);
  const dent = 52 * Math.exp(-((u - 0.7) ** 2 + (v - 0.3) ** 2) / 0.012);
  const structure = base === 'estrutura' ? -6 : 0;
  return 35 + wave + bump + dent + structure + (rnd() - 0.5) * 6;
}

function points(f: Omit<Facade, 'pontos'>, start: number, phase: number, rnd: () => number) {
  const top = f.pavimentos.at(-1)!;
  const height = top.cotaMm + top.alturaMm;
  const out: Point[] = [];
  f.arames.forEach((w, ai) => {
    for (const floor of f.pavimentos) {
      for (const base of ['estrutura', 'alvenaria'] as const) {
        // Estrutura perto do piso (viga/laje); alvenaria no meio do pavimento.
        const y = floor.cotaMm + (base === 'estrutura' ? 150 : floor.alturaMm / 2);
        const t = syntheticThickness(w.xMm / f.larguraMm, y / height, base, phase, rnd);
        const missing = rnd() < 0.02;
        out.push({
          arameId: w.id,
          pavimentoId: floor.id,
          base,
          medidaMm: missing ? null : Math.max(0, round(start + t, 0.5)),
          data: `2026-11-${pad(10 + (ai % 5), 2)}`,
          observacao: missing ? 'Sem acesso ao ponto' : '',
        });
      }
    }
  });
  return out;
}

/** Projeto sintético completo. `id` e `now` vêm de quem chama (fixos no arquivo de exemplo). */
export function syntheticProject(input: { id: string; now: Date; seed?: number }): Project {
  const rnd = seededRandom(input.seed ?? SYNTHETIC_SEED);
  const perfil = exampleProfile();
  const fachadas = FACADES.map((def, i): Facade => {
    const prefix = `f${i + 1}`;
    const pavimentos = floors(prefix);
    const arames = wires(prefix, def.code, def.larguraMm);
    const facade = {
      id: prefix,
      nome: def.nome,
      larguraMm: def.larguraMm,
      partidaMm: def.partidaMm,
      pavimentos,
      arames,
      vaos: openings(prefix, arames, pavimentos),
      juntasVerticaisMm: [def.larguraMm / 2],
      zonasTela: [],
      areas: [],
    };
    const start = def.partidaMm ?? perfil.partida.padraoMm;
    return { ...facade, pontos: points(facade, start, i * 0.37, rnd) };
  });
  const at = input.now.toISOString();
  return {
    id: input.id,
    nome: 'Edifício Exemplo (dados sintéticos)',
    criadoEm: at,
    atualizadoEm: at,
    perfil,
    fachadas,
    cenarios: [
      { id: 'c1', nome: 'Plano de projeto', observacao: '', origem: 'levantamento', fachadas: [] },
    ],
  };
}
