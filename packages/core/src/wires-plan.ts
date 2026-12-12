/**
 * Proposta de arames (ADR 0007). Pura: recebe a largura, os vãos, as juntas verticais e os arames
 * travados, e devolve as posições x. A distância máxima entre arames vem do perfil (talisca H).
 */
import type { Facade, Opening, Wire } from './model';
import { LIMITS } from './model';
import { nextWireLabel, sortedWires } from './project';

/** Pontos obrigatórios a menos disto de um arame travado fundem-se nele (mm; sanidade, não norma). */
const MERGE_MM = 50;
/** Arame proposto a menos disto de um existente é o mesmo arame. */
const SAME_MM = 1;

export interface WireProposal {
  xMm: number;
  /** Cai dentro da largura de um vão (a regra de distância máxima não deixou evitar). */
  sobreVao: boolean;
  /** Já é um arame travado da fachada. */
  travado: boolean;
}

export type WireProposalResult =
  { ok: true; arames: WireProposal[] } | { ok: false; error: string };

export interface WireProposalInput {
  larguraMm: number;
  vaos: ReadonlyArray<Pick<Opening, 'poligono'>>;
  juntasMm: readonly number[];
  travadosMm: readonly number[];
  distanciaMaxMm: number;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Faixa x (mm) de cada vão, cortada à fachada. */
function spans(input: WireProposalInput): Array<[number, number]> {
  return input.vaos.map((v) => {
    const xs = v.poligono.map((p) => p.xMm);
    return [Math.max(0, Math.min(...xs)), Math.min(input.larguraMm, Math.max(...xs))];
  });
}

/** Obrigatórios: bordas da fachada, bordas dos vãos e juntas; os travados vencem os que ficam perto. */
function mandatory(input: WireProposalInput, vaoSpans: Array<[number, number]>) {
  const wanted = [0, input.larguraMm, ...vaoSpans.flat(), ...input.juntasMm]
    .filter((x) => x >= 0 && x <= input.larguraMm)
    .map(r3)
    .sort((a, b) => a - b);
  const locked = [...new Set(input.travadosMm.map(r3))];
  const out = locked.map((xMm) => ({ xMm, travado: true }));
  for (const x of wanted) {
    const near = out.some((o) => Math.abs(o.xMm - x) < MERGE_MM);
    if (!near) out.push({ xMm: x, travado: false });
  }
  return out.sort((a, b) => a.xMm - b.xMm);
}

const insideSpan = (x: number, vaoSpans: Array<[number, number]>) =>
  vaoSpans.some(([a, b]) => x > a && x < b);

/** Intermediários igualmente espaçados entre dois pontos, sem passar do máximo (limite inclusivo). */
function between(a: number, b: number, max: number): number[] {
  const n = Math.ceil(r3((b - a) / max)) - 1;
  return Array.from({ length: Math.max(0, n) }, (_, i) => r3(a + ((b - a) * (i + 1)) / (n + 1)));
}

export function proposeWires(input: WireProposalInput): WireProposalResult {
  if (!(input.larguraMm > 0)) return { ok: false, error: 'A fachada precisa ter largura.' };
  if (!(input.distanciaMaxMm > 0)) {
    return { ok: false, error: 'Defina a distância máxima entre taliscas no perfil.' };
  }
  const vaoSpans = spans(input);
  const base = mandatory(input, vaoSpans);
  // Conta antes de gerar: espaçamento minúsculo não aloca nada.
  let total = base.length;
  for (let i = 0; i + 1 < base.length; i++) {
    total += Math.max(
      0,
      Math.ceil(r3((base[i + 1]!.xMm - base[i]!.xMm) / input.distanciaMaxMm)) - 1,
    );
    if (total > LIMITS.arames) return tooMany();
  }
  const all: WireProposal[] = [];
  for (let i = 0; i < base.length; i++) {
    const cur = base[i]!;
    all.push({ xMm: cur.xMm, sobreVao: false, travado: cur.travado });
    const next = base[i + 1];
    if (!next) break;
    for (const x of keepMids(cur.xMm, next.xMm, input.distanciaMaxMm, vaoSpans)) {
      all.push({ xMm: x, sobreVao: insideSpan(x, vaoSpans), travado: false });
    }
  }
  return all.length > LIMITS.arames ? tooMany() : { ok: true, arames: all };
}

const tooMany = (): WireProposalResult => ({
  ok: false,
  error: `A proposta passa de ${LIMITS.arames} arames: o espaçamento do perfil é pequeno demais para a largura.`,
});

/**
 * Intermediários entre dois obrigatórios. Evitar vãos: descarta o que cai dentro de um vão se a
 * distância até o próximo ponto que fica (um intermediário fora de vão ou o obrigatório seguinte)
 * continuar dentro do máximo. Passada única, de trás para frente, para o próximo ponto fora de vão.
 */
function keepMids(a: number, b: number, max: number, vaoSpans: Array<[number, number]>): number[] {
  const mids = between(a, b, max);
  const nextOutside: number[] = new Array<number>(mids.length);
  let ahead = b;
  for (let k = mids.length - 1; k >= 0; k--) {
    nextOutside[k] = ahead;
    if (!insideSpan(mids[k]!, vaoSpans)) ahead = mids[k]!;
  }
  const kept: number[] = [];
  let prev = a;
  mids.forEach((x, k) => {
    if (insideSpan(x, vaoSpans) && nextOutside[k]! - prev <= max) return;
    kept.push(x);
    prev = x;
  });
  return kept;
}

export interface WirePlan {
  /** Existentes mantidos (travados ou na posição proposta). */
  manter: Wire[];
  /** Posições a criar. */
  acrescentar: WireProposal[];
  /** Existentes não travados sem correspondente na proposta. */
  remover: Wire[];
  /** Medidas dos arames a remover. */
  pontosPerdidos: number;
}

/** Compara a proposta com os arames da fachada: o que manter, acrescentar e remover. */
export function planWires(facade: Facade, proposal: WireProposal[]): WirePlan {
  const wires = sortedWires(facade);
  const taken = new Set<string>();
  const acrescentar: WireProposal[] = [];
  for (const p of proposal) {
    const hit = wires.find((w) => !taken.has(w.id) && Math.abs(w.xMm - p.xMm) <= SAME_MM);
    if (hit) taken.add(hit.id);
    else acrescentar.push(p);
  }
  const manter = wires.filter((w) => taken.has(w.id) || w.travado);
  const remover = wires.filter((w) => !taken.has(w.id) && !w.travado);
  const gone = new Set(remover.map((w) => w.id));
  return {
    manter,
    acrescentar,
    remover,
    pontosPerdidos: facade.pontos.filter((pt) => gone.has(pt.arameId)).length,
  };
}

/** Aplica o plano: remove, acrescenta com rótulo novo e id de `newId`; os criados ficam destravados. */
export function applyWirePlan(facade: Facade, plan: WirePlan, newId: () => string): Facade {
  const gone = new Set(plan.remover.map((w) => w.id));
  const prefix = labelPrefix(facade);
  let next: Facade = {
    ...facade,
    arames: facade.arames.filter((w) => !gone.has(w.id)),
    pontos: facade.pontos.filter((pt) => !gone.has(pt.arameId)),
  };
  for (const p of plan.acrescentar) {
    const wire: Wire = { id: newId(), rotulo: nextWireLabel(next), xMm: p.xMm, travado: false };
    next = { ...next, arames: [...next.arames, wire] };
  }
  return prefix === null ? next : relabelByPosition(next, prefix);
}

/** Prefixo comum dos rótulos (`N` em N1, N2…) quando todos seguem o padrão letras + número; senão, null. */
function labelPrefix(f: Facade): string | null {
  const prefixes = new Set(f.arames.map((a) => /^([A-Za-z]+)\d+$/.exec(a.rotulo)?.[1] ?? ''));
  const [only] = prefixes;
  return prefixes.size === 1 && only ? only : prefixes.size === 0 ? 'A' : null;
}

/** Rótulos em ordem da esquerda para a direita (`N1`, `N2`…): os pontos medidos seguem pelo id. */
function relabelByPosition(f: Facade, prefix: string): Facade {
  const order = sortedWires(f).map((w, i) => [w.id, `${prefix}${i + 1}`] as const);
  const label = new Map(order);
  return { ...f, arames: f.arames.map((w) => ({ ...w, rotulo: label.get(w.id) ?? w.rotulo })) };
}

/** Menor deslocamento (mm) que conta como mover um arame. */
export const MOVE_EPS_MM = 0.5;

export interface DistancePlan {
  /** Arames na ordem da esquerda para a direita, com a posição nova (mm). */
  moves: Array<{ wireId: string; fromMm: number; toMm: number; locked: boolean }>;
  /** Arames travados que mudariam de posição: só entram no resultado se `allowLocked`. */
  lockedMoves: number;
}

export type DistanceResult =
  { ok: true; plan: DistancePlan; facade: Facade } | { ok: false; error: string };

/**
 * Posição dos arames a partir das distâncias ao arame anterior (ADR 0010): cada x novo é o do
 * anterior (já recalculado) mais a distância; distância ausente mantém o espaçamento atual do
 * par; o primeiro arame é a referência. Recusa o plano todo se algum arame sair da largura ou
 * dois ficarem na mesma posição. Travado não se move, salvo `allowLocked`.
 */
export function planWireDistances(
  f: Facade,
  distancesMm: ReadonlyMap<string, number | null>,
  allowLocked: boolean,
): DistanceResult {
  const wires = sortedWires(f);
  const moves: DistancePlan['moves'] = [];
  let prevOld = 0;
  let prevNew = 0;
  let lockedMoves = 0;
  for (let i = 0; i < wires.length; i++) {
    const w = wires[i]!;
    let to = w.xMm;
    if (i > 0) {
      const d = distancesMm.get(w.id) ?? null;
      to = prevNew + (d ?? w.xMm - prevOld);
      if (d !== null && !(d > 0))
        return { ok: false, error: 'A distância entre arames precisa ser maior que zero.' };
    }
    // Ruído de ponto flutuante não é movimento: dentro de meio milímetro o arame fica onde está.
    if (Math.abs(to - w.xMm) < MOVE_EPS_MM) to = w.xMm;
    if (to !== w.xMm && w.travado) {
      lockedMoves++;
      if (!allowLocked) to = w.xMm;
    }
    if (to > f.larguraMm || to < 0) {
      return { ok: false, error: `O arame ${w.rotulo} sairia da largura da fachada.` };
    }
    if (i > 0 && !(to > prevNew)) {
      return {
        ok: false,
        error: `O arame ${w.rotulo} ficaria na posição do anterior ou antes dele.`,
      };
    }
    moves.push({ wireId: w.id, fromMm: w.xMm, toMm: to, locked: w.travado });
    prevOld = w.xMm;
    prevNew = to;
  }
  const byId = new Map(moves.map((m) => [m.wireId, m.toMm]));
  const facade = { ...f, arames: f.arames.map((a) => ({ ...a, xMm: byId.get(a.id) ?? a.xMm })) };
  return { ok: true, plan: { moves, lockedMoves }, facade };
}
