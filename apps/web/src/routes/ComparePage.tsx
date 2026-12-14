import { useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router';
import {
  compareQuantities,
  evaluateScenarioOrMeasurement,
  facadeCellCap,
  GAP_KINDS,
  SurfaceBudgetError,
  thicknessDiff,
  type Project,
  type QuantityDiff,
  type ScenarioEvaluation,
} from '@fassad/core';
import { Card, Empty, ErrorText, Field, PageHeader, Select } from '../ui/kit';
import { formatM2, formatM3 } from '../ui/units';
import { formatMm } from '../ui/format';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { GapMap } from './GapMap';
import { GAP_STYLE } from './scenario-labels';
import { P } from './paths';

const BASELINE = 'levantamento';

const DIFF_ROW: Record<QuantityDiff['key'], { label: string; fmt: (v: number) => string }> = {
  mortarM3: { label: 'Argamassa', fmt: formatM3 },
  cutM2: { label: 'Corte: área', fmt: formatM2 },
  cutVolumeM3: { label: 'Corte: volume a remover', fmt: formatM3 },
  meshLiquidM2: { label: 'Tela, área líquida', fmt: formatM2 },
  outM2: { label: 'Fora do admissível', fmt: formatM2 },
  infeasibleM2: { label: 'Camadas que não cabem no mínimo e máximo', fmt: formatM2 },
};

type Side = ScenarioEvaluation | string;

function useSides(project: Project, facadeId: string, a: string, b: string): [Side, Side] {
  return useMemo(() => {
    const f = project.fachadas.find((x) => x.id === facadeId);
    if (!f) return ['Fachada não encontrada.', 'Fachada não encontrada.'];
    const cap = facadeCellCap(project.fachadas.length);
    const one = (id: string): Side => {
      try {
        const sc = id === BASELINE ? null : (project.cenarios.find((c) => c.id === id) ?? null);
        return evaluateScenarioOrMeasurement(f, sc, project.perfil, cap);
      } catch (e) {
        if (e instanceof SurfaceBudgetError) return e.message;
        throw e;
      }
    };
    return [one(a), one(b)];
  }, [project, facadeId, a, b]);
}

function DiffTable({ rows, nameA, nameB }: { rows: QuantityDiff[]; nameA: string; nameB: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left">
            <th className="py-1 pr-3">Quantitativo</th>
            <th className="py-1 pr-3 text-right">{nameA}</th>
            <th className="py-1 pr-3 text-right">{nameB}</th>
            <th className="py-1 text-right">Diferença (A − B)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const { label, fmt } = DIFF_ROW[r.key];
            return (
              <tr key={r.key} className="border-t border-line">
                <td className="py-1 pr-3">{label}</td>
                <td className="py-1 pr-3 text-right tabular-nums">{fmt(r.a)}</td>
                <td className="py-1 pr-3 text-right tabular-nums">{fmt(r.b)}</td>
                <td className="py-1 text-right tabular-nums">
                  {r.diff > 0 ? '+' : ''}
                  {fmt(r.diff)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SideCard({ name, side }: { name: string; side: ScenarioEvaluation }) {
  const g = side.gaps;
  const present = GAP_KINDS.filter((k) => g.areaM2[k] > 0);
  return (
    <Card className="space-y-3">
      <h2>{name}</h2>
      <GapMap facade={side.facade} regions={g.regions} title={name} />
      {present.length === 0 ? (
        <p className="text-sm text-positive">
          Sem lacunas: a decisão cobre o que o levantamento exige.
        </p>
      ) : (
        <ul className="space-y-1 text-sm">
          {present.map((k) => (
            <li key={k} className="flex justify-between gap-3">
              <span>{GAP_STYLE[k].label}</span>
              <span className="tabular-nums">{formatM2(g.areaM2[k])}</span>
            </li>
          ))}
        </ul>
      )}
      {g.truncated && (
        <p className="text-sm text-attention">Havia regiões demais: só as maiores aparecem.</p>
      )}
    </Card>
  );
}

function CompareBody({
  project,
  facadeId,
  a,
  b,
}: {
  project: Project;
  facadeId: string;
  a: string;
  b: string;
}) {
  const [sa, sb] = useSides(project, facadeId, a, b);
  const nameOf = (id: string) =>
    id === BASELINE ? 'Medição' : (project.cenarios.find((c) => c.id === id)?.nome ?? '');
  if (typeof sa === 'string' || typeof sb === 'string') {
    return <ErrorText>{typeof sa === 'string' ? sa : (sb as string)}</ErrorText>;
  }
  const diff = thicknessDiff(sa.surface, sb.surface);
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card className="space-y-3">
        <h2>Diferença de quantitativos</h2>
        <DiffTable rows={compareQuantities(sa, sb)} nameA={nameOf(a)} nameB={nameOf(b)} />
        {diff && (
          <p className="text-sm">
            Maior diferença de espessura entre os lados: {formatMm(diff.maxAbsMm)}. Área em que a
            classe muda: {formatM2(diff.classChangedM2)}.
          </p>
        )}
        <p className="text-xs ui-muted">
          Os totais de cada lado são os mesmos da tela de quantitativos para o mesmo cenário.
        </p>
      </Card>
      <SideCard name={`A: ${nameOf(a)}`} side={sa} />
      <SideCard name={`B: ${nameOf(b)}`} side={sb} />
    </div>
  );
}

export function ComparePage() {
  const { projectId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const [params, setParams] = useSearchParams();
  const back = project ? P.cenarios(project.id) : '/';
  if (!project) {
    return (
      <RouteMissing
        title="Comparar cenários"
        back={back}
        loading={loading}
        message="Projeto não encontrado neste navegador."
      />
    );
  }
  const ids = new Set([BASELINE, ...project.cenarios.map((c) => c.id)]);
  const pick = (key: string, fallback: string) => {
    const v = params.get(key);
    return v && ids.has(v) ? v : fallback;
  };
  const a = pick('a', project.cenarios[0]?.id ?? BASELINE);
  const b = pick('b', BASELINE);
  const facadeId = project.fachadas.some((f) => f.id === params.get('f'))
    ? params.get('f')!
    : (project.fachadas[0]?.id ?? '');
  const set = (key: string, value: string) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.set(key, value);
      return next;
    });
  const options = [
    <option key={BASELINE} value={BASELINE}>
      Medição (superfície de controle)
    </option>,
    ...project.cenarios.map((c) => (
      <option key={c.id} value={c.id}>
        {c.nome}
      </option>
    )),
  ];
  return (
    <>
      <PageHeader title="Comparar cenários" back={back} />
      {project.fachadas.length === 0 ? (
        <Card>
          <Empty>Este projeto ainda não tem fachadas.</Empty>
        </Card>
      ) : (
        <>
          <Card className="grid gap-4 sm:grid-cols-3">
            <Field label="Fachada">
              <Select value={facadeId} onChange={(e) => set('f', e.target.value)}>
                {project.fachadas.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Lado A">
              <Select value={a} onChange={(e) => set('a', e.target.value)}>
                {options}
              </Select>
            </Field>
            <Field label="Lado B">
              <Select value={b} onChange={(e) => set('b', e.target.value)}>
                {options}
              </Select>
            </Field>
          </Card>
          <CompareBody project={project} facadeId={facadeId} a={a} b={b} />
        </>
      )}
    </>
  );
}
