import { useMemo, useState } from 'react';
import {
  applyFormChanges,
  entryStatus,
  formChanges,
  lockedMoves,
  parseDigits,
  currentGapMm,
  currentMeasureMm,
  type Facade,
  type FormEntry,
  type Project,
  type RowStatus,
} from '@fassad/core';
import type { Ink } from '@fassad/forms';
import { Button, Card, ErrorText } from '../ui/kit';
import { formatMm } from '../ui/format';
import { formatCount, plural } from '../ui/units';
import { useProjects } from '../state/projects';

export interface PhotoRow {
  key: string;
  label: string;
  digits: number;
  /** Recorte da foto (URL de dados). */
  image: string;
  ink: Ink[];
  /** Valor previsto impresso na folha (só distância). */
  expectedMm: number | null;
}

const STATUS_TEXT: Record<RowStatus | 'pendente' | 'erro', string> = {
  branco: 'Em branco',
  nova: 'Nova',
  alterada: 'Muda',
  igual: 'Igual',
  invalida: 'Recusada',
  pendente: 'Falta digitar',
  erro: 'Valor inválido',
};

const hasInk = (r: PhotoRow) => r.ink.some((i) => i !== 'blank');

/** Valor anterior do ponto, para mostrar ao lado do digitado. */
function previous(f: Facade, key: string): number | null {
  const [t, w, fl, b] = key.split(':');
  if (t === 'd') return w ? currentGapMm(f, w) : null;
  return w && fl && (b === 'alvenaria' || b === 'estrutura') ? currentMeasureMm(f, w, fl, b) : null;
}

function useRowState(project: Project, facade: Facade, rows: PhotoRow[]) {
  const [text, setText] = useState<Record<string, string>>({});
  const ceiling = project.perfil.levantamento.medidaMaximaMm;
  return useMemo(() => {
    const entries: FormEntry[] = [];
    const status: Record<string, RowStatus | 'pendente' | 'erro'> = {};
    for (const r of rows) {
      const read = parseDigits(text[r.key] ?? '', r.digits);
      if (!read.ok) status[r.key] = 'erro';
      else if (read.value === null) status[r.key] = hasInk(r) ? 'pendente' : 'branco';
      else {
        status[r.key] = entryStatus(facade, r.key, read.value, ceiling);
        entries.push({ key: r.key, valueMm: read.value });
      }
    }
    return { text, setText, entries, status, ceiling };
  }, [rows, text, facade, ceiling]);
}

function RowItem(props: {
  row: PhotoRow;
  facade: Facade;
  value: string;
  status: RowStatus | 'pendente' | 'erro';
  onChange: (v: string) => void;
}) {
  const { row: r, facade, value, status } = props;
  const prev = previous(facade, r.key);
  return (
    <li className="grid gap-2 border-b border-line py-2 sm:grid-cols-[1fr_auto_8rem_7rem] sm:items-center">
      <div className="min-w-0 text-sm">
        <div className="font-medium">{r.label}</div>
        <div className="text-xs ui-muted">
          Antes: {prev === null ? 'sem valor' : formatMm(Math.round(prev))}
          {r.expectedMm !== null && ` · previsto na folha: ${formatMm(r.expectedMm)}`}
        </div>
      </div>
      <img
        src={r.image}
        alt={`Recorte da folha: ${r.label}`}
        className="h-10 max-w-full rounded border border-line"
      />
      <input
        className="ui-field h-control"
        inputMode="numeric"
        aria-label={`Valor em milímetros: ${r.label}`}
        value={value}
        onChange={(e) => props.onChange(e.target.value)}
        maxLength={r.digits + 2}
      />
      <span
        className={`text-xs font-medium ${status === 'pendente' || status === 'erro' || status === 'invalida' ? 'text-negative' : ''}`}
      >
        {STATUS_TEXT[status]}
      </span>
    </li>
  );
}

/** Conferência da foto: valor digitado ao lado do recorte; só grava depois de confirmar. */
export function FormReview(props: {
  project: Project;
  facade: Facade;
  rows: PhotoRow[];
  revision: number;
  onDone: (message: string) => void;
}) {
  const { project, facade, rows } = props;
  const s = useRowState(project, facade, rows);
  const update = useProjects((st) => st.update);
  const [allowLocked, setAllowLocked] = useState(false);
  const [error, setError] = useState('');
  const changes = useMemo(
    () => formChanges(facade, s.entries, s.ceiling),
    [facade, s.entries, s.ceiling],
  );
  const locked = useMemo(() => lockedMoves(facade, changes.distances), [facade, changes]);
  const pending = rows.filter((r) => s.status[r.key] === 'pendente').length;
  const invalid = rows.filter((r) => s.status[r.key] === 'erro').length;
  const total = changes.measures.length + changes.distances.size;
  const confirm = async () => {
    if (useProjects.getState().current?.revision !== props.revision) {
      return setError('O projeto mudou depois que você abriu esta tela. Importe a foto de novo.');
    }
    const now = new Date();
    const result = applyFormChanges(project, facade.id, changes, allowLocked, now);
    if (!result.ok) return setError(result.error);
    const ok = await update(() => result.project);
    if (!ok) return setError(useProjects.getState().error || 'Não foi possível gravar.');
    setError('');
    props.onDone(
      `${plural(changes.measures.length, 'medida gravada', 'medidas gravadas')} e ${plural(changes.distances.size, 'distância aplicada', 'distâncias aplicadas')}; ${plural(result.movedWires, 'arame mudou', 'arames mudaram')} de posição.`,
    );
  };
  return (
    <Card className="space-y-3">
      <h2>Conferência</h2>
      <p className="text-sm">
        Digite o valor de cada caixa olhando o recorte, em milímetros e sem vírgula. Linha com
        escrita e sem valor digitado não é gravada: nada vira número sozinho.
      </p>
      <ul>
        {rows.map((r) => (
          <RowItem
            key={r.key}
            row={r}
            facade={facade}
            value={s.text[r.key] ?? ''}
            status={s.status[r.key] ?? 'branco'}
            onChange={(v) => s.setText((t) => ({ ...t, [r.key]: v }))}
          />
        ))}
      </ul>
      <p className="text-sm">
        {formatCount(changes.counts.nova)} novas, {formatCount(changes.counts.alterada)} que mudam
        um valor e {formatCount(changes.counts.igual)} iguais.
        {changes.distances.size > 0 &&
          ' Distâncias alteradas movem os arames seguintes: confira o mapa depois.'}
      </p>
      {locked > 0 && (
        <label className="flex items-start gap-2 border-l-4 border-attention pl-3 text-sm">
          <input
            type="checkbox"
            checked={allowLocked}
            onChange={(e) => setAllowLocked(e.target.checked)}
          />
          <span>
            {plural(locked, 'arame travado mudaria', 'arames travados mudariam')} de posição. Marque
            para permitir; sem marcar, ficam onde estão.
          </span>
        </label>
      )}
      {pending > 0 && (
        <p className="border-l-4 border-attention pl-3 text-sm">
          {plural(
            pending,
            'linha tem escrita e está sem valor',
            'linhas têm escrita e estão sem valor',
          )}
          : não serão gravadas. Digite o valor para incluí-las.
        </p>
      )}
      {invalid > 0 && (
        <p className="text-sm text-negative">
          {plural(invalid, 'valor inválido', 'valores inválidos')}: use só dígitos, sem vírgula.
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <Button disabled={invalid > 0 || total === 0} onClick={() => void confirm()}>
        Gravar {plural(total, 'alteração', 'alterações')}
      </Button>
    </Card>
  );
}
