import type { ChangeLogEntry } from '@fassad/core';
import { Card, CardTitle } from '../ui/kit';

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};

/** Registro das alterações do trabalho atual, da mais recente para a mais antiga; vai junto com o cenário. */
export function ChangeLogCard({ log }: { log: readonly ChangeLogEntry[] }) {
  return (
    <Card className="space-y-2 p-3">
      <CardTitle
        help={
          <p>
            Cada corte, mudança de espessura mínima, ajuste e troca do ponto crítico fica registrado
            aqui. O registro é gravado junto com o cenário quando você o salva.
          </p>
        }
      >
        Registro de alterações
      </CardTitle>
      {log.length === 0 ? (
        <p className="text-sm ui-muted">Nenhuma alteração ainda.</p>
      ) : (
        <ol className="max-h-56 space-y-1 overflow-y-auto text-sm">
          {[...log].reverse().map((e, i) => (
            <li key={`${e.em}-${i}`} className="border-t border-line pt-1">
              <span className="block text-xs tabular-nums ui-muted">{when(e.em)}</span>
              {e.texto}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
