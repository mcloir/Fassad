import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { MAX_MEASUREMENT_POINTS } from '@fassad/core';
import { Button, Card, ErrorText, Field, Input } from '../ui/kit';
import { parseDecimal } from '../ui/format';

interface Row {
  nome: string;
  cota: string;
}

function rowsOf(json: string): Row[] {
  try {
    const list = JSON.parse(json) as Array<{ nome?: unknown; alturaMm?: unknown }>;
    return list.map((p) => ({ nome: String(p.nome ?? ''), cota: String(p.alturaMm ?? '') }));
  } catch {
    return [];
  }
}

/** Texto inválido vira `null` no JSON, que o esquema do perfil recusa no campo certo. */
const toJson = (rows: Row[]) =>
  JSON.stringify(rows.map((r) => ({ nome: r.nome, alturaMm: parseDecimal(r.cota) })));

/**
 * Pontos de medição de uma fachada nova (ADR 0021): nome e cota (mm) acima do piso. Os valores de
 * partida são exemplos; a lista é copiada para cada fachada nova e pode ser ajustada por fachada.
 */
export function DefaultPointsCard({
  initial,
  error,
  onChange,
}: {
  initial: string;
  error: string | undefined;
  onChange: (json: string) => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsOf(initial));
  const apply = (next: Row[]) => {
    setRows(next);
    onChange(toJson(next));
  };
  const edit = (i: number, part: Partial<Row>) =>
    apply(rows.map((r, k) => (k === i ? { ...r, ...part } : r)));
  return (
    <Card className="space-y-3">
      <h2>Pontos de medição de uma fachada nova</h2>
      <p className="text-xs ui-muted">
        Altura, acima do piso do pavimento, em que se mede a distância do arame à superfície.
        Valores de exemplo (alvenaria a 1400 mm, concreto a 2500 mm): ajuste à prática do projeto.
      </p>
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-wrap items-end gap-2">
            <Field label="Nome" className="min-w-[10rem] flex-1">
              <Input
                value={r.nome}
                maxLength={40}
                onChange={(e) => edit(i, { nome: e.target.value })}
              />
            </Field>
            <Field label="Cota acima do piso (mm)" className="w-44">
              <Input
                inputMode="decimal"
                value={r.cota}
                onChange={(e) => edit(i, { cota: e.target.value })}
              />
            </Field>
            <button
              type="button"
              className="ui-icon-btn"
              aria-label={`Remover o ponto ${r.nome || i + 1}`}
              title="Remover o ponto"
              disabled={rows.length <= 1}
              onClick={() => apply(rows.filter((_, k) => k !== i))}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        disabled={rows.length >= MAX_MEASUREMENT_POINTS}
        onClick={() => apply([...rows, { nome: '', cota: '' }])}
      >
        Acrescentar ponto
      </Button>
      <ErrorText>
        {error ? 'Confira os pontos: nome de uma linha e cota em mm, maior que zero.' : ''}
      </ErrorText>
    </Card>
  );
}
