import { useState } from 'react';
import { CHANGE_LOG_MAX, type ChangeLogEntry, type Facade } from '@fassad/core';
import { formatMmOne } from '../ui/format';
import { refLabel, type PointRef } from './criticalFollow';

/** Registro das alterações do trabalho atual; trocar de cenário carrega o registro dele. */
export function useChangeLog() {
  const [log, setLog] = useState<ChangeLogEntry[]>([]);
  /** Acrescenta uma entrada; com `merge`, troca a última se ela começar com esse prefixo (ex.: digitação). */
  const note = (texto: string, merge?: string) =>
    setLog((l) => {
      const keep = merge && l.at(-1)?.texto.startsWith(merge) ? l.slice(0, -1) : l;
      return [...keep, { em: new Date().toISOString(), texto }].slice(-CHANGE_LOG_MAX);
    });
  return { log, note, replaceLog: setLog };
}

export const ADJUST_PREFIX = 'Ajuste de espessura';
export const EMIN_PREFIX = 'Espessura mínima';

export const adjustText = (mm: number) => `${ADJUST_PREFIX}: ${formatMmOne(mm)} em toda a fachada.`;
export const eMinText = (eMin: string, deltaMm: number | null) =>
  `${EMIN_PREFIX}: ${eMin.trim()} mm${deltaMm === null ? '' : ` (Δ = ${formatMmOne(deltaMm)})`}.`;

/** Texto do registro de um corte (ou da remoção dele) e do que ele provocou no ponto crítico e no Δ. */
export function cutText(
  facade: Facade,
  at: PointRef,
  mm: number | null,
  critical: { from: PointRef; to: PointRef; deltaFrom: number; deltaTo: number | null },
): string {
  const label = refLabel(facade, at);
  const first =
    mm !== null && mm > 0
      ? `Corte de ${formatMmOne(mm)} em ${label}.`
      : `Corte removido em ${label}.`;
  const moved = refLabel(facade, critical.from) !== refLabel(facade, critical.to);
  const parts = [first];
  if (moved) parts.push(`O ponto crítico passou para ${refLabel(facade, critical.to)}.`);
  if (critical.deltaTo !== null && critical.deltaTo !== critical.deltaFrom) {
    parts.push(`Δ de ${formatMmOne(critical.deltaFrom)} para ${formatMmOne(critical.deltaTo)}.`);
  }
  return parts.join(' ');
}
