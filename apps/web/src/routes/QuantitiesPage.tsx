import { useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  combineMeans,
  taliscaCount,
  sumBuckets,
  sumMesh,
  type Bucket,
  type Project,
  type ThicknessStats,
} from '@fassad/core';
import { Card, Empty, Field, PageHeader, Select } from '../ui/kit';
import { KIND_STYLES, OPENING_LABEL, swatchStyle } from '../ui/classes';
import { formatMm } from '../ui/format';
import { formatCount, formatM, formatM2, formatM3 } from '../ui/units';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { MeshCard } from './MeshCard';
import { useAllQuantities } from './useSurface';
import { P } from './paths';

const ALL = 'todas';
const NONE: ThicknessStats = { areaM2: 0, meanMm: null, floors: [] };

const AREA_COLUMNS: ReadonlyArray<{ kind: number; key: keyof Bucket }> = [
  { kind: 2, key: 'cutM2' },
  { kind: 3, key: 'singleM2' },
  { kind: 4, key: 'meshM2' },
  { kind: 5, key: 'outM2' },
  { kind: 0, key: 'noDataM2' },
];

function AreasTable({
  rows,
  total,
  firstColumn,
}: {
  rows: Array<{ id: string; label: string; b: Bucket }>;
  total: Bucket;
  firstColumn: string;
}) {
  const cell = 'px-2 py-1.5 text-right tabular-nums whitespace-nowrap';
  const line = (label: string, b: Bucket, strong = false) => (
    <tr key={label} className={strong ? 'border-t border-line font-semibold' : ''}>
      <th scope="row" className="px-2 py-1.5 text-left font-medium">
        {label}
      </th>
      <td className={cell}>{formatM2(b.coatableM2)}</td>
      {AREA_COLUMNS.map((c) => (
        <td key={c.key} className={cell}>
          {formatM2(b[c.key])}
        </td>
      ))}
    </tr>
  );
  const all = [...rows.map((r) => ({ label: r.label, b: r.b })), { label: 'Total', b: total }];
  return (
    <>
      <ul className="divide-y divide-line sm:hidden">
        {all.map((r) => (
          <li key={r.label} className="space-y-1 py-2">
            <p className="flex justify-between font-medium">
              <span>{r.label}</span>
              <span className="tabular-nums">{formatM2(r.b.coatableM2)}</span>
            </p>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-xs">
              {AREA_COLUMNS.map((c) => (
                <div key={c.key} className="contents">
                  <dt className="ui-muted">{KIND_STYLES.find((k) => k.kind === c.kind)!.label}</dt>
                  <dd className="text-right tabular-nums">{formatM2(r.b[c.key])}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="text-xs ui-muted">
              <th scope="col" className="px-2 py-1.5 text-left font-medium">
                {firstColumn}
              </th>
              <th scope="col" className="px-2 py-1.5 text-right font-medium">
                Área revestível
              </th>
              {AREA_COLUMNS.map((c) => {
                const style = KIND_STYLES.find((k) => k.kind === c.kind)!;
                return (
                  <th key={c.key} scope="col" className="px-2 py-1.5 text-right font-medium">
                    <span className="inline-flex flex-col items-end gap-1">
                      <span
                        className="inline-block h-3 w-4 rounded-sm"
                        style={swatchStyle(style)}
                        aria-hidden
                      />
                      {style.label}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => line(r.label, r.b))}
            {line('Total', total, true)}
          </tbody>
        </table>
      </div>
    </>
  );
}

function wireTotals(list: ReadonlyArray<{ wireCount: number; wireLengthM: number }>) {
  return {
    count: list.reduce((n, q) => n + q.wireCount, 0),
    lengthM: list.reduce((n, q) => n + q.wireLengthM, 0),
  };
}

function Materials({
  b,
  wires,
  taliscas,
}: {
  b: Bucket;
  wires: { count: number; lengthM: number };
  taliscas: number;
}) {
  const rows: Array<[string, string]> = [
    ['Argamassa, total', formatM3(b.mortarM3)],
    ['  camada única', formatM3(b.singleMortarM3)],
    ['  cheia (primeira camada)', formatM3(b.fillMortarM3)],
    ['  camada final', formatM3(b.finalMortarM3)],
    ['Corte: área', formatM2(b.cutM2)],
    ['Corte: volume a remover da base', formatM3(b.cutVolumeM3)],
    ['Tela por espessura (sem transpasse nem perda)', formatM2(b.meshByThicknessM2)],
    [OPENING_LABEL, formatM2(b.openingM2)],
    ['Taliscas (estimativa)', `${formatCount(taliscas)} un`],
    ['Arames', `${formatCount(wires.count)} un`],
    ['Arames, comprimento total', formatM(wires.lengthM * 1000)],
  ];
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className={k.startsWith('  ') ? 'pl-4 ui-muted' : ''}>{k.trim()}</dt>
          <dd className="text-right tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Notices({ failed, coarse, asked }: { failed: string[]; coarse: string[]; asked: number }) {
  return (
    <>
      {failed.length > 0 && (
        <p className="text-sm text-attention">
          Atenção: {failed.join(', ')} passa do limite de cálculo (vãos demais para a malha) e ficou
          fora destes números.
        </p>
      )}
      {coarse.length > 0 && (
        <p className="text-sm text-attention">
          Atenção: pelo teto de células, a malha de {coarse.join(', ')} é mais grossa que os{' '}
          {formatMm(asked)} pedidos; os números ficam mais aproximados.
        </p>
      )}
    </>
  );
}

function ProfileLine({ project }: { project: Project }) {
  const limits = project.perfil.camadas;
  return (
    <p className="text-sm text-slate-600 dark:text-slate-300">
      {project.nome} · perfil «{project.perfil.nome}»: camada de {formatMm(limits.minimaMm)} a{' '}
      {formatMm(limits.maximaMm)}, total até {formatMm(limits.totalMaximaMm)}.
    </p>
  );
}

/** Espessura média do revestimento (média ponderada pela área), da fachada ou do projeto. */
function MeanLine({
  stats,
  facadeId,
}: {
  stats: Map<string, ThicknessStats>;
  facadeId: string | undefined;
}) {
  const m = combineMeans(facadeId ? [stats.get(facadeId) ?? NONE] : [...stats.values()]);
  return (
    <p className="text-sm">
      <span className="ui-muted">Espessura média do revestimento: </span>
      <span className="font-medium tabular-nums">
        {m.meanMm === null ? 'sem dado' : formatMm(m.meanMm)}
      </span>
      {m.meanMm !== null && (
        <span className="ui-muted"> (média pela área, em {formatM2(m.areaM2)} com medida)</span>
      )}
    </p>
  );
}

/** Taliscas (estimativa) de uma fachada, ou de todas sem `facadeId`. */
const taliscasOf = (project: Project, facadeId: string | undefined) =>
  project.fachadas
    .filter((f) => !facadeId || f.id === facadeId)
    .reduce((n, f) => n + taliscaCount(f, project.perfil).total, 0);

type MaterialsProps = React.ComponentProps<typeof Materials>;

function MaterialsCard(props: MaterialsProps) {
  return (
    <Card className="space-y-3">
      <h2>Materiais e serviços</h2>
      <Materials {...props} />
      <p className="text-xs ui-muted">
        Arame vai da base ao topo da fachada. A tela com transpasse, perda e rolos está no cartão
        abaixo.
      </p>
    </Card>
  );
}

function ClassNote() {
  return (
    <p className="text-xs ui-muted">
      A soma das classes e do "sem dado" é a área revestível: a fachada menos os vãos. "Sem dado" é
      lacuna de medida, borda além dos arames extremos ou trecho fora de pavimento: não vira zero.
    </p>
  );
}

export function QuantitiesPage() {
  const { projectId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const { list: all, meshes, stats, failed } = useAllQuantities(project);
  const [which, setWhich] = useState(ALL);
  const back = project ? P.painel(project.id) : '/';

  if (!project) {
    return (
      <RouteMissing
        title="Quantitativos"
        back={back}
        loading={loading}
        message="Projeto não encontrado neste navegador."
      />
    );
  }
  const names = new Map(project.fachadas.map((f) => [f.id, f.nome]));
  const one = all.find((q) => q.facadeId === which);
  const shown = one ?? sumBuckets(all);
  const wires = wireTotals(one ? [one] : all);
  const taliscas = taliscasOf(project, one?.facadeId);
  const resolutions = all.filter((q) => q.resolutionMm > project.perfil.calculo.resolucaoMm);
  return (
    <>
      <PageHeader title="Quantitativos" back={back} />
      <ProfileLine project={project} />
      {project.fachadas.length === 0 ? (
        <Card>
          <Empty>
            Este projeto ainda não tem fachadas.{' '}
            <Link to={P.geometria(project.id)} className="font-medium text-accent">
              Cadastre na aba Geometria.
            </Link>
          </Empty>
        </Card>
      ) : (
        <>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card className="space-y-3">
              <div className="max-w-sm">
                <Field label="Fachada">
                  <Select value={which} onChange={(e) => setWhich(e.target.value)}>
                    <option value={ALL}>Todas as fachadas</option>
                    {project.fachadas.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nome}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <h2>Áreas por classe</h2>
              {one ? (
                <AreasTable
                  firstColumn="Pavimento"
                  rows={[...one.floors]
                    .reverse()
                    .map((f) => ({ id: f.floor.id, label: f.floor.nome, b: f }))}
                  total={one}
                />
              ) : (
                <AreasTable
                  firstColumn="Fachada"
                  rows={all.map((q) => ({
                    id: q.facadeId,
                    label: names.get(q.facadeId) ?? '',
                    b: q,
                  }))}
                  total={shown}
                />
              )}
              <MeanLine stats={stats} facadeId={one?.facadeId} />
              <ClassNote />
            </Card>
            <div className="space-y-4">
              <MaterialsCard b={shown} wires={wires} taliscas={taliscas} />
              <MeshCard
                title="Tela"
                mesh={
                  one ? meshes.get(one.facadeId)! : sumMesh([...meshes.values()], project.perfil)
                }
              />
            </div>
          </div>
          <Notices
            failed={failed}
            coarse={resolutions.map((q) => names.get(q.facadeId) ?? '')}
            asked={project.perfil.calculo.resolucaoMm}
          />
        </>
      )}
    </>
  );
}
