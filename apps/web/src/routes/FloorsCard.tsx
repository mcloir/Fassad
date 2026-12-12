import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import {
  appendFloor,
  LIMITS,
  putFacade,
  putFloor,
  removeFloor,
  restackFloors,
  sortedFloors,
  type Facade,
  type Floor,
} from '@fassad/core';
import { Button, Card, Empty, ErrorText, Input } from '../ui/kit';
import { formatLevel, mToField, parseMToMm, plural } from '../ui/units';
import { useProjects } from '../state/projects';

/** Linha editável de um pavimento: grava ao sair do campo; altura nova reempilha os de cima. */
function FloorRow({ facade, floor }: { facade: Facade; floor: Floor }) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState(floor.nome);
  const [altura, setAltura] = useState(mToField(floor.alturaMm));
  const [error, setError] = useState('');

  const commit = async () => {
    const alturaMm = parseMToMm(altura);
    if (!nome.trim()) return setError('Informe o nome do pavimento.');
    if (alturaMm === null || alturaMm <= 0) return setError('Altura em metros, maior que zero.');
    if (nome.trim() === floor.nome && alturaMm === floor.alturaMm) return setError('');
    setError('');
    const next = restackFloors(putFloor(facade, { ...floor, nome: nome.trim(), alturaMm }));
    await update((p, now) => putFacade(p, next, now));
  };
  const remove = async () => {
    const points = facade.pontos.filter((p) => p.pavimentoId === floor.id).length;
    const what = points > 0 ? ` e ${plural(points, 'ponto medido', 'pontos medidos')} nele` : '';
    if (!window.confirm(`Remover o pavimento "${floor.nome}"${what}?`)) return;
    const next = restackFloors(removeFloor(facade, floor.id));
    await update((p, now) => putFacade(p, next, now));
  };

  return (
    <li className="space-y-1 py-2">
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Nome do pavimento ${floor.nome}`}
          className="min-w-0 flex-1"
          value={nome}
          maxLength={LIMITS.nome}
          onChange={(e) => setNome(e.target.value)}
          onBlur={() => void commit()}
        />
        <Input
          aria-label={`Altura do pavimento ${floor.nome} (m)`}
          className="w-20"
          inputMode="decimal"
          value={altura}
          onChange={(e) => setAltura(e.target.value)}
          onBlur={() => void commit()}
        />
        <button
          type="button"
          className="ui-icon-btn"
          aria-label={`Remover o pavimento ${floor.nome}`}
          title="Remover pavimento (pede confirmação)"
          onClick={() => void remove()}
        >
          <Trash2 aria-hidden className="h-5 w-5" />
        </button>
      </div>
      <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
        Piso em {formatLevel(floor.cotaMm)}
      </p>
      <ErrorText>{error}</ErrorText>
    </li>
  );
}

function AddFloorForm({ facade }: { facade: Facade }) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState('');
  const [altura, setAltura] = useState('');
  const [error, setError] = useState('');
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const alturaMm = parseMToMm(altura);
    if (!nome.trim()) return setError('Informe o nome do pavimento.');
    if (alturaMm === null || alturaMm <= 0) return setError('Informe a altura em metros.');
    setError('');
    const next = appendFloor(facade, { id: crypto.randomUUID(), nome, alturaMm });
    if (await update((p, now) => putFacade(p, next, now))) {
      setNome('');
      setAltura('');
    }
  };
  return (
    <form className="space-y-2 border-t border-line pt-3" onSubmit={(e) => void add(e)} noValidate>
      <h3>Novo pavimento (entra no topo)</h3>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Nome do novo pavimento"
          placeholder="Nome, ex.: 3º pavimento"
          className="min-w-32 flex-1"
          value={nome}
          maxLength={LIMITS.nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <Input
          aria-label="Altura do novo pavimento (m)"
          placeholder="Altura (m)"
          className="w-28"
          inputMode="decimal"
          value={altura}
          onChange={(e) => setAltura(e.target.value)}
        />
        <Button type="submit">Adicionar pavimento</Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

export function FloorsCard({ facade }: { facade: Facade }) {
  // De cima para baixo, como se vê a fachada.
  const floors = sortedFloors(facade).reverse();
  return (
    <Card className="space-y-2">
      <h2>Pavimentos</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        De cima para baixo: nome e altura (m). A cota do piso segue a pilha de pavimentos. As
        alterações são gravadas ao sair do campo; remover pede confirmação.
      </p>
      {floors.length === 0 ? (
        <Empty>Nenhum pavimento. Adicione o primeiro (térreo) abaixo.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {floors.map((f) => (
            <FloorRow key={`${f.id}|${f.nome}|${f.alturaMm}`} facade={facade} floor={f} />
          ))}
        </ul>
      )}
      <AddFloorForm facade={facade} />
    </Card>
  );
}
