import { type AreaType, type AutoArea, type AutoAreas } from '@fassad/core';
import { Button, Card, ErrorText } from '../ui/kit';
import { formatM, formatM2 } from '../ui/units';
import { AREA_STYLE } from './AreaEditor';

const TYPE_ORDER: Record<AreaType, number> = { corte: 0, tela: 1, cheia: 2 };

/** Faixa do retângulo em metros, para distinguir regiões de mesma área. */
function bounds(a: AutoArea) {
  const xs = a.poligono.map((p) => p.xMm);
  const ys = a.poligono.map((p) => p.yMm);
  const range = (v: number[]) => `${formatM(Math.min(...v))} a ${formatM(Math.max(...v))}`;
  return `x ${range(xs)} · y ${range(ys)}`;
}

/** Regiões por relevância: corte primeiro, depois tela, depois cheia; maiores antes. */
export const rankAuto = (auto: AutoArea[]) =>
  [...auto].sort((a, b) => TYPE_ORDER[a.tipo] - TYPE_ORDER[b.tipo] || b.areaM2 - a.areaM2);

const LIST_MAX = 12;
export const DRAW_MAX = 40;

function AutoList({ ranked, onAccept }: { ranked: AutoArea[]; onAccept: (a: AutoArea) => void }) {
  const top = ranked.slice(0, LIST_MAX);
  return (
    <ul className="space-y-1">
      {top.map((a, i) => (
        <li key={i} className="flex min-h-control items-center justify-between gap-3 text-sm">
          <span className="min-w-0">
            {AREA_STYLE[a.tipo].label} · {formatM2(a.areaM2)}
            <span className="block text-xs ui-muted">{bounds(a)}</span>
          </span>
          <Button variant="secondary" onClick={() => onAccept(a)}>
            Aceitar
          </Button>
        </li>
      ))}
      {ranked.length > top.length && (
        <li className="text-xs ui-muted">
          Lista com {LIST_MAX} de {ranked.length} regiões, por tipo e tamanho; o desenho mostra as{' '}
          {Math.min(DRAW_MAX, ranked.length)} primeiras.
        </li>
      )}
    </ul>
  );
}

export function AutoCard({
  show,
  onToggle,
  error,
  auto,
  onAccept,
}: {
  show: boolean;
  onToggle: () => void;
  error: string;
  auto: AutoAreas | null;
  onAccept: (a: AutoArea) => void;
}) {
  return (
    <Card className="space-y-3">
      <h2>Regiões automáticas</h2>
      <p className="text-xs ui-muted">
        A classificação por espessura vira regiões retangulares (uma simplificação). Aceite uma para
        editá-la como área desenhada.
      </p>
      <Button variant="secondary" onClick={onToggle} aria-pressed={show}>
        {show ? 'Ocultar regiões automáticas' : 'Mostrar regiões automáticas'}
      </Button>
      <ErrorText>{error}</ErrorText>
      {auto?.truncated && (
        <p className="text-sm text-attention">
          Havia regiões demais: só as maiores foram mantidas.
        </p>
      )}
      {auto && <AutoList ranked={rankAuto(auto.areas)} onAccept={onAccept} />}
    </Card>
  );
}
