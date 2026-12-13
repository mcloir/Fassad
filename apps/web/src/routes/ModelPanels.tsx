import { useMemo, useState } from 'react';
import type { MeshSurface, SurfaceSet } from '@fassad/core';
import type { ObjUnit, UpAxis } from '@fassad/modelo3d';
import {
  Button,
  Card,
  Empty,
  Field,
  Input,
  SearchInput,
  Segmented,
  Select,
  Toolbar,
} from '../ui/kit';
import { formatM, formatM2, plural } from '../ui/units';
import type { ModelData } from '../model/modelTypes';

export type Role = '' | 'contorno' | 'vao';
export type Roles = ReadonlyMap<number, Role>;

export const ROLE_LABEL: Record<Role, string> = {
  '': 'Não usar',
  contorno: 'Contorno da fachada',
  vao: 'Vão',
};

const UNITS: ReadonlyArray<{ value: ObjUnit | ''; label: string }> = [
  { value: 'mm', label: 'mm' },
  { value: 'cm', label: 'cm' },
  { value: 'm', label: 'm' },
  { value: 'in', label: 'polegada' },
];
const AXES: ReadonlyArray<{ value: UpAxis | ''; label: string }> = [
  { value: 'z', label: 'Z para cima' },
  { value: 'y', label: 'Y para cima' },
];

export const MODEL_WARNING =
  'Importe só modelos que você conhece. O arquivo é lido aqui, no seu computador; nada é gravado antes de você aplicar.';

/** Unidade e eixo vertical do OBJ: sem valor padrão, o usuário escolhe e confere o tamanho (ADR 0026). */
export function UnitCard(props: {
  unit: ObjUnit | '';
  upAxis: UpAxis | '';
  data: ModelData | null;
  onUnit: (u: ObjUnit) => void;
  onAxis: (a: UpAxis) => void;
}) {
  const { data } = props;
  return (
    <Card className="space-y-3">
      <h2>Unidade e eixo do modelo</h2>
      <p className="text-sm">
        O OBJ não traz unidade. Escolha a que o modelo usa e confira abaixo as dimensões que
        resultam.
      </p>
      <Segmented
        label="Unidade do modelo"
        value={props.unit}
        options={UNITS}
        onChange={(v) => v && props.onUnit(v)}
      />
      <Segmented
        label="Eixo vertical do modelo"
        value={props.upAxis}
        options={AXES}
        onChange={(v) => v && props.onAxis(v)}
      />
      {data && (
        <p className="text-sm tabular-nums">
          Caixa do modelo: {formatM(data.size.x)} × {formatM(data.size.y)} × {formatM(data.size.z)}{' '}
          (altura {formatM(data.size.z)}).
        </p>
      )}
      {data && !data.plausible && (
        <p className="text-sm text-attention">
          Atenção: a maior dimensão está fora do esperado para um edifício. Confira a unidade.
        </p>
      )}
    </Card>
  );
}

const orientation = (s: MeshSurface) => {
  const nz = Math.abs(s.normal[2]);
  return nz < 0.5 ? 'vertical' : nz > 0.9 ? 'horizontal' : 'inclinada';
};

const PAGE = 100;

interface TableProps {
  set: SurfaceSet;
  names: readonly string[];
  roles: Roles;
  onRole: (id: number, role: Role) => void;
}

/** Lista as superfícies candidatas, com pesquisa e filtro; mostra um trecho por vez (ADR 0026). */
export function SurfaceTable({ set, names, roles, onRole }: TableProps) {
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<'verticais' | 'todas'>('verticais');
  const [shown, setShown] = useState(PAGE);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return set.surfaces.filter((s) => {
      if (only === 'verticais' && orientation(s) === 'horizontal') return false;
      return q === '' || `superficie ${s.id + 1} ${names[s.id] ?? ''}`.toLowerCase().includes(q);
    });
  }, [set, names, query, only]);
  return (
    <Card className="space-y-3">
      <h2>Superfícies do modelo</h2>
      <p className="text-sm">
        Marque as superfícies que formam a fachada (contorno) e as que são vãos. Planos paralelos em
        profundidades diferentes (saques e reentrâncias) entram juntos; planos não paralelos devem
        virar fachadas separadas.
      </p>
      <Toolbar>
        <SearchInput
          value={query}
          placeholder="Pesquisar superfície"
          aria-label="Pesquisar superfície"
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
        />
        <Select
          aria-label="Mostrar"
          value={only}
          onChange={(e) => setOnly(e.target.value as 'verticais' | 'todas')}
        >
          <option value="verticais">Verticais e inclinadas</option>
          <option value="todas">Todas</option>
        </Select>
      </Toolbar>
      {rows.length === 0 && <Empty>Nenhuma superfície para mostrar.</Empty>}
      <ul className="divide-y divide-line">
        {rows.slice(0, shown).map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
            <div className="min-w-48 flex-1 text-sm">
              <div className="font-medium">
                Superfície {s.id + 1}
                {names[s.id] ? (
                  <>
                    {' '}
                    · <bdi>{names[s.id]}</bdi>
                  </>
                ) : null}
              </div>
              <div className="text-xs ui-muted tabular-nums">
                {formatM2(s.areaMm2 / 1e6)} · {formatM(s.max[0] - s.min[0])} ×{' '}
                {formatM(s.max[1] - s.min[1])} × {formatM(s.max[2] - s.min[2])} · {orientation(s)}
              </div>
            </div>
            <Select
              aria-label={`Papel da superfície ${s.id + 1}`}
              value={roles.get(s.id) ?? ''}
              onChange={(e) => onRole(s.id, e.target.value as Role)}
            >
              {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
      {rows.length > shown && (
        <Button variant="secondary" onClick={() => setShown(shown + PAGE)}>
          Mostrar mais ({plural(rows.length - shown, 'restante', 'restantes')})
        </Button>
      )}
      <p className="text-xs ui-muted">
        {plural(set.surfaces.length, 'superfície', 'superfícies')}
        {set.omitted > 0 && ` (mais ${set.omitted} menores não listadas)`}
        {set.degenerate > 0 &&
          ` · ${plural(set.degenerate, 'triângulo vazio descartado', 'triângulos vazios descartados')}`}
      </p>
    </Card>
  );
}

/** Planta do modelo: cada superfície é a sua pegada (x, y). Contorno em traço grosso, vão tracejado. */
export function SurfacePlan({ set, roles }: { set: SurfaceSet; roles: Roles }) {
  const box = useMemo(() => {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const s of set.surfaces) {
      b.x0 = Math.min(b.x0, s.min[0]);
      b.y0 = Math.min(b.y0, s.min[1]);
      b.x1 = Math.max(b.x1, s.max[0]);
      b.y1 = Math.max(b.y1, s.max[1]);
    }
    return b;
  }, [set]);
  const w = Math.max(box.x1 - box.x0, 1);
  const h = Math.max(box.y1 - box.y0, 1);
  const pad = Math.max(w, h) * 0.04;
  // Moldura com altura mínima: uma planta fina (fachada longa e rasa) continua legível.
  const vbW = w + 2 * pad;
  const vbH = Math.max(h + 2 * pad, vbW * 0.3);
  const vbY = -(box.y1 + pad) - (vbH - (h + 2 * pad)) / 2;
  const ordered = [...set.surfaces].sort(
    (a, b) => Number(roles.has(a.id)) - Number(roles.has(b.id)),
  );
  return (
    <Card className="space-y-3">
      <h2>Planta do modelo</h2>
      <svg
        role="img"
        aria-label="Planta do modelo com as superfícies marcadas"
        viewBox={`${box.x0 - pad} ${vbY} ${vbW} ${vbH}`}
        className="max-h-80 w-full"
      >
        {ordered.map((s) => {
          const role = roles.get(s.id) ?? '';
          return (
            <path
              key={s.id}
              d={`M${s.min[0]} ${-s.min[1]}H${s.max[0]}V${-s.max[1]}H${s.min[0]}Z`}
              fill="none"
              vectorEffect="non-scaling-stroke"
              strokeWidth={role === 'contorno' ? 4 : role === 'vao' ? 3 : 1}
              strokeDasharray={role === 'vao' ? '6 4' : undefined}
              className={role ? 'stroke-accent' : 'stroke-slate-400'}
            />
          );
        })}
      </svg>
      <p className="text-xs ui-muted">
        Vista de cima. Traço grosso: contorno da fachada. Traço tracejado: vão. Traço fino: não
        usada.
      </p>
    </Card>
  );
}

/** Cotas dos pisos (mm): digitadas pelo usuário, separadas por ponto e vírgula. */
export function FloorsField(props: { value: string; bad: boolean; onChange: (v: string) => void }) {
  return (
    <Card className="space-y-3">
      <h2>Linhas de piso</h2>
      <Field
        label="Cotas dos pisos, em mm"
        hint="Altura de cada piso a partir do zero do modelo, separadas por ponto e vírgula. Ex.: 3000; 6000; 9000"
      >
        <Input
          inputMode="decimal"
          value={props.value}
          aria-invalid={props.bad}
          onChange={(e) => props.onChange(e.target.value)}
        />
      </Field>
      {props.bad && (
        <p className="text-sm text-red-600">Informe só números, separados por ponto e vírgula.</p>
      )}
    </Card>
  );
}
