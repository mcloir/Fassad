import {
  facadeHeightMm,
  isLegacy,
  measuredPoints,
  pointName,
  surveyPoints,
  type Facade,
  type Project,
  type RankedPoint,
} from '@fassad/core';
import { Card } from '../ui/kit';
import { FacadeSketch, type SketchPoint } from '../ui/FacadeSketch';
import { formatMm } from '../ui/format';

type Rank = Pick<RankedPoint, 'kind' | 'order'>;

const MARK = { protruding: '▲', deep: '▼' } as const;
const NAME = { protruding: 'Mais saliente', deep: 'Mais profundo' } as const;

/** Realce da célula: cor + contorno + marca (▲ ▼) com a ordem; o primeiro de cada lado ganha anel e peso. */
export function rankCellClass(r: Rank | undefined): string {
  if (!r) return '';
  const tone =
    r.kind === 'protruding'
      ? 'border-negative bg-negative/10 ring-negative'
      : 'border-attention bg-attention/10 ring-attention';
  return r.order === 1 ? `${tone} ring-2 font-semibold` : tone;
}

/** Marca pequena no canto da célula: forma e número, para não depender só da cor. */
export function RankBadge({ rank }: { rank: Rank }) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute left-1.5 top-0.5 text-[11px] leading-none ${
        rank.kind === 'protruding' ? 'text-negative' : 'text-attention'
      }`}
    >
      {MARK[rank.kind]}
      {rank.order}
    </span>
  );
}

export const rankLabel = (r: Rank) => `${NAME[r.kind]} ${r.order}`;

/** Chave de um ponto medido (arame, pavimento e ponto de medição). */
export const rankKey = (p: { arameId: string; pavimentoId: string; base: string }) =>
  `${p.arameId}|${p.pavimentoId}|${p.base}`;

/** Lista dos extremos com a posição (arame, pavimento) e a medida. */
export function ExtremeSummary({ ranked, facade }: { ranked: RankedPoint[]; facade: Facade }) {
  const wires = new Map(facade.arames.map((w) => [w.id, w.rotulo]));
  const floors = new Map(facade.pavimentos.map((p) => [p.id, p.nome]));
  const group = (kind: Rank['kind']) =>
    ranked.filter((r) => r.kind === kind).sort((a, b) => a.order - b.order);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {(['protruding', 'deep'] as const).map((kind) => (
        <div key={kind} className="space-y-1">
          <h3>
            {MARK[kind]} {kind === 'protruding' ? 'Mais salientes' : 'Mais profundos'}
          </h3>
          <p className="text-xs ui-muted">
            {kind === 'protruding'
              ? 'Menor medida: a base mais perto do arame.'
              : 'Maior medida: a base mais longe do arame.'}
          </p>
          <ol className="space-y-0.5 text-sm">
            {group(kind).map((r) => (
              <li key={r.order} className="flex justify-between gap-2 tabular-nums">
                <span>
                  {MARK[kind]}
                  {r.order} · {wires.get(r.point.arameId)} · {floors.get(r.point.pavimentoId)}
                  {facade.pontosMedicao.length > 1 &&
                    ` · ${pointName(facade.pontosMedicao, r.point.base)}`}
                </span>
                <span className="font-medium">{formatMm(r.point.medidaMm)}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

/** Elevação da fachada com a malha de pontos medidos e a lista dos extremos. */
export function ExtremesCard({
  project,
  facade,
  ranked,
}: {
  project: Project;
  facade: Facade;
  ranked: RankedPoint[];
}) {
  const surveyed = new Set(surveyPoints(facade.pontosMedicao).map((p) => p.id));
  const byKey = new Map(ranked.map((r) => [rankKey(r.point), r]));
  const pontos: SketchPoint[] = measuredPoints(facade, project.perfil)
    .filter((p) => surveyed.has(p.base))
    .map((p) => {
      const r = byKey.get(rankKey(p));
      return { xMm: p.xMm, yMm: p.yMm, extreme: r && { kind: r.kind, order: r.order } };
    });
  return (
    <Card className="space-y-3">
      <h2>Malha medida na elevação</h2>
      <FacadeSketch
        larguraMm={facade.larguraMm}
        alturaMm={facadeHeightMm(facade)}
        pavimentos={facade.pavimentos}
        vaos={facade.vaos.map((v) => v.poligono)}
        zonasTela={[]}
        juntasMm={facade.juntasVerticaisMm}
        arames={facade.arames.map((a) => ({
          xMm: a.xMm,
          kind: a.travado ? 'travado' : 'existente',
        }))}
        pontos={pontos}
        rotulos={{
          arames: facade.arames.map((a) => ({ xMm: a.xMm, texto: a.rotulo })),
          pavimentos: facade.pavimentos.map((p) => ({
            yMm: p.cotaMm + p.alturaMm / 2,
            texto: p.nome.split(' ')[0]!,
          })),
        }}
      />
      <p className="text-xs ui-muted">
        {isLegacy(facade.pontosMedicao)
          ? 'Cada ponto fica na altura de medida do pavimento (no meio da faixa de alvenaria).'
          : 'Cada ponto fica na cota do seu ponto de medição, acima do piso do pavimento.'}
      </p>
    </Card>
  );
}
