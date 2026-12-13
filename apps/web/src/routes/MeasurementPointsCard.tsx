import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import {
  addMeasurementPoint,
  defineLegacyHeight,
  isLegacy,
  LIMITS,
  MAX_MEASUREMENT_POINTS,
  measuredCount,
  putFacade,
  removeMeasurementPoint,
  renameMeasurementPoint,
  setPointHeight,
  type Facade,
  type MeasurementPoint,
  type PointEdit,
} from '@fassad/core';
import { Button, Card, ErrorText, Field, Input } from '../ui/kit';
import { formatMm, parseDecimal } from '../ui/format';
import { formatM } from '../ui/units';
import { newId } from '../state/ids';
import { useProjects } from '../state/projects';

/** Grava a edição na fachada; a recusa do núcleo volta como texto junto ao campo. */
function useEdit(facade: Facade, setError: (e: string) => void) {
  const update = useProjects((s) => s.update);
  return async (r: PointEdit) => {
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    setError('');
    return update((p, now) => putFacade(p, r.facade, now));
  };
}

function PointRow({ facade, point }: { facade: Facade; point: MeasurementPoint }) {
  const [nome, setNome] = useState(point.nome);
  const [cota, setCota] = useState(point.alturaMm === null ? '' : String(point.alturaMm));
  const [error, setError] = useState('');
  const apply = useEdit(facade, setError);
  const count = measuredCount(facade, point.id);

  const commit = async () => {
    if (nome.trim() !== point.nome) return apply(renameMeasurementPoint(facade, point.id, nome));
    const mm = parseDecimal(cota);
    if (point.alturaMm === null || mm === point.alturaMm) return setError('');
    if (mm === null) return setError('Informe a cota em mm, maior que zero.');
    if (count > 0) {
      const ok = window.confirm(
        `Mudar a cota de "${point.nome}" para ${formatMm(mm)}? As ${count} medidas dele ficam como estão; só a posição no mapa muda.`,
      );
      if (!ok) return setCota(String(point.alturaMm));
    }
    return apply(setPointHeight(facade, point.id, mm));
  };
  const remove = async () => {
    const what = count > 0 ? ` e as ${count} medidas dele` : '';
    if (!window.confirm(`Remover o ponto "${point.nome}"${what}? Isso não pode ser desfeito.`))
      return;
    return apply(removeMeasurementPoint(facade, point.id));
  };

  return (
    <li className="space-y-1 py-2">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Nome" className="min-w-[10rem] flex-1">
          <Input
            value={nome}
            maxLength={LIMITS.nomePonto}
            onChange={(e) => setNome(e.target.value)}
            onBlur={() => void commit()}
          />
        </Field>
        <Field label="Cota acima do piso (mm)" className="w-44">
          <Input
            inputMode="decimal"
            value={cota}
            disabled={point.alturaMm === null}
            onChange={(e) => setCota(e.target.value)}
            onBlur={() => void commit()}
          />
        </Field>
        <button
          type="button"
          className="ui-icon-btn"
          aria-label={`Remover o ponto ${point.nome}`}
          title="Remover o ponto"
          disabled={facade.pontosMedicao.length <= 1}
          onClick={() => void remove()}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {point.alturaMm !== null && (
        <p className="text-xs ui-muted tabular-nums">
          {formatM(point.alturaMm)} acima do piso · {count} medidas
        </p>
      )}
      <ErrorText>{error}</ErrorText>
    </li>
  );
}

function AddPoint({ facade }: { facade: Facade }) {
  const [nome, setNome] = useState('');
  const [cota, setCota] = useState('');
  const [error, setError] = useState('');
  const apply = useEdit(facade, setError);
  const full = facade.pontosMedicao.length >= MAX_MEASUREMENT_POINTS;
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const mm = parseDecimal(cota);
    if (mm === null) return setError('Informe a cota em mm, maior que zero.');
    if (await apply(addMeasurementPoint(facade, { id: newId(), nome, alturaMm: mm }))) {
      setNome('');
      setCota('');
    }
  };
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => void add(e)} noValidate>
      <Field label="Novo ponto" className="min-w-[10rem] flex-1">
        <Input
          value={nome}
          maxLength={LIMITS.nomePonto}
          onChange={(e) => setNome(e.target.value)}
        />
      </Field>
      <Field label="Cota acima do piso (mm)" className="w-44">
        <Input inputMode="decimal" value={cota} onChange={(e) => setCota(e.target.value)} />
      </Field>
      <Button type="submit" variant="secondary" disabled={full}>
        Acrescentar
      </Button>
      {full && (
        <p className="w-full text-xs ui-muted">
          Limite de {MAX_MEASUREMENT_POINTS} pontos por fachada.
        </p>
      )}
      <div className="w-full">
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function LegacyNotice({ facade }: { facade: Facade }) {
  const [cota, setCota] = useState('');
  const [error, setError] = useState('');
  const apply = useEdit(facade, setError);
  const structure = facade.pontosMedicao.find((p) => p.id === 'estrutura');
  const lost = structure ? measuredCount(facade, structure.id) : 0;
  const define = async (e: FormEvent) => {
    e.preventDefault();
    const mm = parseDecimal(cota);
    if (mm === null) return setError('Informe a cota em mm, maior que zero.');
    if (
      lost > 0 &&
      !window.confirm(`O ponto de estrutura e as ${lost} medidas dele serão removidos. Continuar?`)
    )
      return;
    await apply(defineLegacyHeight(facade, mm));
  };
  return (
    <form className="space-y-2" onSubmit={(e) => void define(e)} noValidate>
      <p className="text-sm text-attention">
        Este projeto usa as cotas antigas: o ponto fica no centro do pavimento.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Cota da alvenaria acima do piso (mm)" className="w-64">
          <Input inputMode="decimal" value={cota} onChange={(e) => setCota(e.target.value)} />
        </Field>
        <Button type="submit" variant="secondary">
          Definir cota
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

/** Pontos de medição da fachada (ADR 0021): nome e cota (mm) acima do piso do pavimento. */
export function MeasurementPointsCard({ facade }: { facade: Facade }) {
  const legacy = isLegacy(facade.pontosMedicao);
  return (
    <Card className="space-y-3">
      <h2>Pontos de medição</h2>
      <p className="text-xs ui-muted">
        Altura, a partir do piso do pavimento, em que se mede a distância do arame à superfície. A
        cota é em milímetros (1400 mm = 1,40 m); os valores de partida são exemplos. Pontos acima da
        altura de um pavimento não são medidos nele.
      </p>
      {legacy && <LegacyNotice facade={facade} />}
      <ul className="divide-y divide-line">
        {facade.pontosMedicao.map((p) => (
          <PointRow key={`${p.id}|${p.nome}|${p.alturaMm}`} facade={facade} point={p} />
        ))}
      </ul>
      {!legacy && <AddPoint facade={facade} />}
    </Card>
  );
}
