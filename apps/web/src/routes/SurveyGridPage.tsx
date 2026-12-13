import { useRef, useState, type KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router';
import {
  BASE_LABEL,
  BASES,
  localIsoDate,
  parseMeasure,
  pointKey,
  putFacade,
  setMeasure,
  sortedFloors,
  sortedWires,
  type Base,
  type Facade,
  type Wire,
} from '@fassad/core';
import { Card, Empty, ErrorText, Input, PageHeader, Segmented } from '../ui/kit';
import { decimalToField } from '../ui/format';
import { formatCount, formatLevel, plural } from '../ui/units';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';

const show = (mm: number | null) => (mm === null ? '' : decimalToField(mm));

interface CellProps {
  value: number | null;
  label: string;
  row: number;
  col: number;
  /** Grava o texto digitado; devolve a mensagem de recusa, ou '' se gravou. */
  onCommit: (text: string) => Promise<string>;
  onMove: (row: number, col: number) => void;
}

/** Uma célula de medida: grava ao sair (ou com Enter), Esc desfaz, setas navegam. */
function MeasureCell({ value, label, row, col, onCommit, onMove }: CellProps) {
  const [text, setText] = useState(show(value));
  const [invalid, setInvalid] = useState(false);
  const commit = async () => {
    if (text.trim() === show(value)) return setInvalid(false);
    setInvalid((await onCommit(text)) !== '');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
    const atEnd = el.selectionStart === el.value.length && el.selectionEnd === el.value.length;
    const go = (dr: number, dc: number) => {
      e.preventDefault();
      onMove(row + dr, col + dc);
    };
    if (e.key === 'ArrowDown' || e.key === 'Enter') go(1, 0);
    else if (e.key === 'ArrowUp') go(-1, 0);
    else if (e.key === 'ArrowLeft' && atStart) go(0, -1);
    else if (e.key === 'ArrowRight' && atEnd) go(0, 1);
    else if (e.key === 'Escape') {
      setText(show(value));
      setInvalid(false);
    }
  };
  return (
    <Input
      data-cell={`${row}:${col}`}
      aria-label={label}
      aria-invalid={invalid}
      className={`w-16 px-2 text-right tabular-nums sm:w-20 sm:px-3 ${invalid ? 'border-negative' : ''}`}
      inputMode="decimal"
      autoComplete="off"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={onKeyDown}
    />
  );
}

function GridHead({ wires }: { wires: Wire[] }) {
  return (
    <thead>
      <tr>
        <th
          scope="col"
          className="sticky left-0 z-10 max-w-24 bg-surface p-1 text-left text-xs font-medium sm:max-w-none sm:text-sm"
        >
          Pavimento / arame
        </th>
        {wires.map((w) => (
          <th key={w.id} scope="col" className="p-1 text-right font-medium">
            <span className="block">{w.rotulo}</span>
            <span className="block text-xs font-normal tabular-nums ui-muted">
              {formatLevel(w.xMm)}
            </span>
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Grid({
  facade,
  base,
  ceilingMm,
}: {
  facade: Facade;
  base: Base;
  ceilingMm: number | null;
}) {
  const update = useProjects((s) => s.update);
  const [error, setError] = useState('');
  const table = useRef<HTMLTableElement>(null);
  // De cima para baixo, como se vê a fachada.
  const floors = sortedFloors(facade).reverse();
  const wires = sortedWires(facade);
  const points = new Map(
    facade.pontos.map((pt) => [pointKey({ ...pt, fachadaId: facade.id }), pt.medidaMm]),
  );

  const move = (row: number, col: number) => {
    const target = table.current?.querySelector<HTMLInputElement>(`[data-cell="${row}:${col}"]`);
    if (target) {
      target.focus();
      target.select();
    } else (document.activeElement as HTMLElement | null)?.blur();
  };

  const commit = async (floorId: string, wireId: string, text: string, where: string) => {
    const parsed = parseMeasure(text, ceilingMm);
    if (!parsed.ok) {
      setError(`${where}: ${parsed.error}`);
      return parsed.error;
    }
    setError('');
    const ok = await update((p, now) => {
      const f = p.fachadas.find((x) => x.id === facade.id);
      if (!f) return p;
      const key = { arameId: wireId, pavimentoId: floorId, base };
      return putFacade(p, setMeasure(f, key, parsed.value, localIsoDate(now)), now);
    });
    return ok ? '' : 'Não gravou.';
  };

  return (
    <>
      <ErrorText>{error}</ErrorText>
      <p className="text-xs ui-muted">
        {plural(wires.length, 'arame', 'arames')} nas colunas e{' '}
        {plural(floors.length, 'pavimento', 'pavimentos')} nas linhas
        {wires.length > 3 && ': role a tabela para o lado para ver todos os arames'}.
      </p>
      <div className="max-w-full scroll-pl-28 overflow-x-auto sm:scroll-pl-36">
        <table ref={table} className="border-separate border-spacing-0 text-sm">
          <caption className="sr-only">
            Medidas em mm, base {BASE_LABEL[base]}: pavimentos nas linhas, arames nas colunas
          </caption>
          <GridHead wires={wires} />
          <tbody>
            {floors.map((f, r) => (
              <tr key={f.id}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface p-1 pr-3 text-left font-medium"
                >
                  <span className="block max-w-24 text-xs sm:max-w-none sm:whitespace-nowrap sm:text-sm">
                    {f.nome}
                  </span>
                  <span className="block text-xs font-normal tabular-nums ui-muted">
                    piso {formatLevel(f.cotaMm)}
                  </span>
                </th>
                {wires.map((w, c) => {
                  const value =
                    points.get(
                      pointKey({ fachadaId: facade.id, arameId: w.id, pavimentoId: f.id, base }),
                    ) ?? null;
                  const where = `${f.nome}, arame ${w.rotulo}`;
                  return (
                    <td key={w.id} className="p-1">
                      <MeasureCell
                        key={`${w.id}|${f.id}|${base}|${value}`}
                        value={value}
                        label={`Medida em mm: ${where}, ${BASE_LABEL[base]}`}
                        row={r}
                        col={c}
                        onCommit={(text) => commit(f.id, w.id, text, where)}
                        onMove={move}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function SurveyGridPage() {
  const { projectId, facadeId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const storeError = useProjects((s) => s.error);
  const notice = useProjects((s) => s.notice);
  const [base, setBase] = useState<Base>('alvenaria');
  const facade = project?.fachadas.find((f) => f.id === facadeId);
  const back = project && facade ? `/projetos/${project.id}/fachadas/${facade.id}` : '/';

  if (!project || !facade) {
    return (
      <RouteMissing
        title="Levantamento"
        back={back}
        loading={loading}
        message="Fachada não encontrada neste projeto."
      />
    );
  }
  const slots = facade.arames.length * facade.pavimentos.length;
  const measured = facade.pontos.filter((p) => p.base === base && p.medidaMm !== null).length;
  return (
    <>
      <PageHeader title={`Levantamento: ${facade.nome}`} back={back} />
      <p className="text-sm text-slate-600 dark:text-slate-300">{project.nome}</p>
      {notice && <p className="text-sm text-attention">{notice}</p>}
      <ErrorText>{storeError}</ErrorText>
      <Card className="space-y-3">
        {slots === 0 ? (
          <Empty>
            Esta fachada ainda não tem arames ou pavimentos.{' '}
            <Link to={back} className="font-medium text-accent">
              Cadastre na tela da fachada.
            </Link>
          </Empty>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                label="Base medida"
                value={base}
                onChange={setBase}
                options={BASES.map((b) => ({ value: b, label: BASE_LABEL[b] }))}
              />
              <p className="text-sm tabular-nums">
                {formatCount(measured)} de {formatCount(slots)} pontos medidos nesta base
              </p>
            </div>
            <Grid
              key={base}
              facade={facade}
              base={base}
              ceilingMm={project.perfil.levantamento.medidaMaximaMm}
            />
            <p className="text-xs ui-muted">
              Medida em mm, com vírgula para decimais (ex.: 142,5); vazio = sem medida. Grava ao
              sair do campo. Setas para cima e para baixo trocam de pavimento; setas para os lados
              trocam de arame no começo ou no fim do texto; Enter grava e desce; Esc desfaz. A data
              de hoje fica registrada em cada medida nova.
            </p>
          </>
        )}
      </Card>
    </>
  );
}
