import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import {
  appendWire,
  LIMITS,
  nextWireLabel,
  putFacade,
  putWire,
  removeWire,
  sortedWires,
  type Facade,
  type Wire,
} from '@fassad/core';
import { Button, Card, Empty, ErrorText, Input } from '../ui/kit';
import { mToField, parseMToMm, plural } from '../ui/units';
import { newId } from '../state/ids';
import { useProjects } from '../state/projects';

/** Recusa rótulo ou posição que outro arame da fachada já usa (mensagem junto ao campo). */
function clash(facade: Facade, own: string | null, rotulo: string, xMm: number): string {
  const others = facade.arames.filter((a) => a.id !== own);
  if (others.some((a) => a.rotulo === rotulo)) {
    return `Já existe um arame com o rótulo "${rotulo}" nesta fachada.`;
  }
  if (others.some((a) => a.xMm === xMm)) return 'Já existe um arame nessa posição.';
  return '';
}

/** Linha editável de um arame: grava ao sair do campo; remover pede confirmação. */
function WireRow({ facade, wire }: { facade: Facade; wire: Wire }) {
  const update = useProjects((s) => s.update);
  const [rotulo, setRotulo] = useState(wire.rotulo);
  const [posicao, setPosicao] = useState(mToField(wire.xMm));
  const [error, setError] = useState('');

  const commit = async () => {
    const xMm = parseMToMm(posicao);
    if (!rotulo.trim()) return setError('Informe o rótulo do arame.');
    if (xMm === null || xMm < 0) return setError('Posição em metros, a partir da borda esquerda.');
    if (rotulo.trim() === wire.rotulo && xMm === wire.xMm) return setError('');
    const taken = clash(facade, wire.id, rotulo.trim(), xMm);
    if (taken) return setError(taken);
    setError('');
    const next = putWire(facade, { ...wire, rotulo: rotulo.trim(), xMm });
    await update((p, now) => putFacade(p, next, now));
  };
  const remove = async () => {
    const points = facade.pontos.filter((p) => p.arameId === wire.id).length;
    const what = points > 0 ? ` e ${plural(points, 'ponto', 'pontos')} dele` : '';
    if (!window.confirm(`Remover o arame "${wire.rotulo}"${what}?`)) return;
    await update((p, now) => putFacade(p, removeWire(facade, wire.id), now));
  };

  return (
    <li className="space-y-1 py-2">
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Rótulo do arame ${wire.rotulo}`}
          className="min-w-0 flex-1"
          value={rotulo}
          maxLength={LIMITS.rotuloArame}
          onChange={(e) => setRotulo(e.target.value)}
          onBlur={() => void commit()}
        />
        <Input
          aria-label={`Posição do arame ${wire.rotulo} (m)`}
          className="w-24"
          inputMode="decimal"
          value={posicao}
          onChange={(e) => setPosicao(e.target.value)}
          onBlur={() => void commit()}
        />
        <button
          type="button"
          className="ui-icon-btn"
          aria-label={`Remover o arame ${wire.rotulo}`}
          title="Remover arame (pede confirmação)"
          onClick={() => void remove()}
        >
          <Trash2 aria-hidden className="h-5 w-5" />
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </li>
  );
}

function AddWireForm({ facade }: { facade: Facade }) {
  const update = useProjects((s) => s.update);
  const [rotulo, setRotulo] = useState('');
  const [posicao, setPosicao] = useState('');
  const [error, setError] = useState('');
  const suggested = nextWireLabel(facade);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const xMm = parseMToMm(posicao);
    if (xMm === null || xMm < 0)
      return setError('Informe a posição em metros, a partir da borda esquerda.');
    const label = rotulo.trim() || suggested;
    const taken = clash(facade, null, label, xMm);
    if (taken) return setError(taken);
    setError('');
    const next = appendWire(facade, { id: newId(), rotulo: label, xMm });
    if (await update((p, now) => putFacade(p, next, now))) {
      setRotulo('');
      setPosicao('');
    }
  };
  return (
    <form className="space-y-2 border-t border-line pt-3" onSubmit={(e) => void add(e)} noValidate>
      <h3>Novo arame</h3>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Rótulo do novo arame"
          placeholder={`Rótulo, ex.: ${suggested}`}
          className="min-w-32 flex-1"
          value={rotulo}
          maxLength={LIMITS.rotuloArame}
          onChange={(e) => setRotulo(e.target.value)}
        />
        <Input
          aria-label="Posição do novo arame (m)"
          placeholder="Posição (m)"
          className="w-28"
          inputMode="decimal"
          value={posicao}
          onChange={(e) => setPosicao(e.target.value)}
        />
        <Button type="submit">Adicionar arame</Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

export function WiresCard({ facade }: { facade: Facade }) {
  const wires = sortedWires(facade);
  return (
    <Card className="space-y-2">
      <h2>Arames</h2>
      <p className="text-xs ui-muted">
        Da esquerda para a direita: rótulo e posição (m) a partir da borda esquerda da fachada. As
        alterações são gravadas ao sair do campo; remover apaga também as medidas do arame e pede
        confirmação.
      </p>
      {wires.length === 0 ? (
        <Empty>Nenhum arame. Adicione o primeiro abaixo.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {wires.map((w) => (
            <WireRow key={`${w.id}|${w.rotulo}|${w.xMm}`} facade={facade} wire={w} />
          ))}
        </ul>
      )}
      <AddWireForm facade={facade} />
    </Card>
  );
}
