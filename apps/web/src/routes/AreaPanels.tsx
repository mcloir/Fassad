import { useState } from 'react';
import { AREA_TYPES, polygonAreaMm2, type Area, type AreaType } from '@fassad/core';
import { Button, Card, Field, Input, Select } from '../ui/kit';
import { mToField, parseMToMm, formatM2 } from '../ui/units';
import { AREA_STYLE } from './AreaEditor';

type Pt = { xMm: number; yMm: number };

const ORIGIN_LABEL = { manual: 'desenhada', automatica: 'aceita da classificação' } as const;

/** Lista das áreas da fachada: nome, tipo, origem e área; clicar seleciona. */
export function AreaList({
  areas,
  selectedId,
  onSelect,
}: {
  areas: Area[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (areas.length === 0) {
    return (
      <p className="text-sm ui-muted">
        Nenhuma área ainda. Desenhe uma ou aceite uma região automática.
      </p>
    );
  }
  return (
    <>
      <p className="mb-2 text-xs ui-muted">
        A área de cada linha é a do polígono, com os vãos dentro; o quantitativo de tela desconta os
        vãos e não conta duas vezes o que se sobrepõe.
      </p>
      <ul className="space-y-1">
        {areas.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              aria-pressed={a.id === selectedId}
              onClick={() => onSelect(a.id)}
              className={`flex min-h-control w-full items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm ${
                a.id === selectedId
                  ? 'border-accent bg-accent/10'
                  : 'border-line hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span className="min-w-0 break-words">
                {a.nome} · {AREA_STYLE[a.tipo].label}
                {a.travado ? ' · travada' : ''}
                <span className="block text-xs ui-muted">{ORIGIN_LABEL[a.origem]}</span>
              </span>
              <span className="tabular-nums">{formatM2(polygonAreaMm2(a.poligono) * 1e-6)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function VertexRow({
  index,
  p,
  disabled,
  canRemove,
  onChange,
  onRemove,
}: {
  index: number;
  p: Pt;
  disabled: boolean;
  canRemove: boolean;
  onChange: (p: Pt) => string;
  onRemove: () => void;
}) {
  const [x, setX] = useState(mToField(p.xMm));
  const [y, setY] = useState(mToField(p.yMm));
  const [error, setError] = useState('');
  const commit = () => {
    const xMm = parseMToMm(x);
    const yMm = parseMToMm(y);
    if (xMm === null || yMm === null) return setError('Informe x e y em metros.');
    setError(onChange({ xMm, yMm }));
  };
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[2rem_1fr_1fr_auto] items-center gap-2">
        <span className="text-sm tabular-nums">{index + 1}</span>
        <Input
          aria-label={`Vértice ${index + 1}, x (m)`}
          inputMode="decimal"
          value={x}
          disabled={disabled}
          onChange={(e) => setX(e.target.value)}
          onBlur={commit}
        />
        <Input
          aria-label={`Vértice ${index + 1}, y (m)`}
          inputMode="decimal"
          value={y}
          disabled={disabled}
          onChange={(e) => setY(e.target.value)}
          onBlur={commit}
        />
        <Button
          variant="ghost"
          disabled={disabled || !canRemove}
          onClick={onRemove}
          aria-label={`Remover o vértice ${index + 1}`}
        >
          Remover
        </Button>
      </div>
      {error && <p className="text-xs text-negative">{error}</p>}
    </div>
  );
}

/** Edição da área selecionada: nome, tipo, trava, vértices em metros e exclusão. */
export function AreaDetail({
  area,
  error,
  onChange,
  onDelete,
}: {
  area: Area;
  error: string;
  onChange: (a: Area) => string;
  onDelete: () => void;
}) {
  const locked = area.travado;
  const setVertex = (i: number, p: Pt) =>
    onChange({ ...area, poligono: area.poligono.map((v, k) => (k === i ? p : v)) });
  return (
    <Card className="space-y-3">
      <h2>Área selecionada</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome">
          <Input
            value={area.nome}
            disabled={locked}
            maxLength={80}
            onChange={(e) => onChange({ ...area, nome: e.target.value })}
          />
        </Field>
        <Field label="Tipo">
          <Select
            value={area.tipo}
            disabled={locked}
            onChange={(e) => onChange({ ...area, tipo: e.target.value as AreaType })}
          >
            {AREA_TYPES.map((t) => (
              <option key={t} value={t}>
                {AREA_STYLE[t].label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <p className="text-xs ui-muted">
        Vértices em metros, a partir do canto inferior esquerdo da fachada. Arraste os pontos no
        desenho ou digite.
      </p>
      <div className="space-y-2">
        {area.poligono.map((p, i) => (
          <VertexRow
            key={`${i}:${p.xMm}:${p.yMm}`}
            index={i}
            p={p}
            disabled={locked}
            canRemove={area.poligono.length > 3}
            onChange={(v) => setVertex(i, v)}
            onRemove={() =>
              onChange({ ...area, poligono: area.poligono.filter((_, k) => k !== i) })
            }
          />
        ))}
      </div>
      {error && <p className="text-sm text-negative">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => onChange({ ...area, travado: !locked })}
          aria-pressed={locked}
        >
          {locked ? 'Destravar' : 'Travar'}
        </Button>
        <Button variant="danger" disabled={locked} onClick={onDelete}>
          Excluir área
        </Button>
      </div>
      {locked && <p className="text-xs ui-muted">Travada: não muda nem some até destravar.</p>}
    </Card>
  );
}
