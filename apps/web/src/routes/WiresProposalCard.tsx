import { useMemo, useState } from 'react';
import {
  applyWirePlan,
  facadeHeightMm,
  planWires,
  proposeWires,
  putFacade,
  sortedWires,
  type Facade,
  type Project,
  type WirePlan,
  type WireProposal,
} from '@fassad/core';
import { Button, Card, ErrorText } from '../ui/kit';
import { FacadeSketch, type SketchWire } from '../ui/FacadeSketch';
import { formatMm } from '../ui/format';
import { plural } from '../ui/units';
import { newId } from '../state/ids';
import { useProjects } from '../state/projects';

/** Arames do esboço: o plano (manter/acrescentar/remover) ou, sem plano, os da fachada. */
function sketchWires(facade: Facade, plan: WirePlan | null): SketchWire[] {
  if (!plan) {
    return sortedWires(facade).map((w) => ({
      xMm: w.xMm,
      kind: w.travado ? 'travado' : 'existente',
    }));
  }
  return [
    ...plan.manter.map((w): SketchWire => ({
      xMm: w.xMm,
      kind: w.travado ? 'travado' : 'existente',
    })),
    ...plan.acrescentar.map((p): SketchWire => ({ xMm: p.xMm, kind: 'novo' })),
    ...plan.remover.map((w): SketchWire => ({ xMm: w.xMm, kind: 'remover' })),
  ];
}

/** Esboço da fachada e proposta de arames (ADR 0007): mostra o plano antes de gravar. */
export function WiresProposalCard({ project, facade }: { project: Project; facade: Facade }) {
  const update = useProjects((s) => s.update);
  // A proposta fica guardada e o plano é calculado sobre a fachada de agora (nunca obsoleto).
  const [proposal, setProposal] = useState<WireProposal[] | null>(null);
  const plan = useMemo(() => (proposal ? planWires(facade, proposal) : null), [facade, proposal]);
  const [error, setError] = useState('');
  const max = project.perfil.referencias.taliscaHMm;

  const propose = () => {
    const r = proposeWires({
      larguraMm: facade.larguraMm,
      vaos: facade.vaos,
      juntasMm: facade.juntasVerticaisMm,
      travadosMm: facade.arames.filter((a) => a.travado).map((a) => a.xMm),
      distanciaMaxMm: max,
    });
    if (!r.ok) {
      setProposal(null);
      return setError(r.error);
    }
    setError('');
    setProposal(r.arames);
  };
  const apply = async () => {
    if (!plan) return;
    if (plan.pontosPerdidos > 0) {
      const what = `${plural(plan.remover.length, 'arame', 'arames')} e ${plural(plan.pontosPerdidos, 'medida', 'medidas')}`;
      if (!window.confirm(`Remover ${what}? Isso não pode ser desfeito.`)) return;
    }
    const ok = await update((p, now) => {
      // Refaz o plano sobre a fachada atual do projeto (outra aba pode ter mudado).
      const current = p.fachadas.find((f) => f.id === facade.id) ?? facade;
      return putFacade(p, applyWirePlan(current, planWires(current, proposal ?? []), newId), now);
    });
    if (ok) setProposal(null);
  };

  return (
    <Card className="space-y-3">
      <h2>Esboço e proposta de arames</h2>
      <FacadeSketch
        larguraMm={facade.larguraMm}
        alturaMm={facadeHeightMm(facade)}
        pavimentos={facade.pavimentos}
        vaos={facade.vaos.map((v) => v.poligono)}
        zonasTela={facade.zonasTela.map((z) => z.poligono)}
        juntasMm={facade.juntasVerticaisMm}
        arames={sketchWires(facade, plan)}
      />
      <p className="text-xs ui-muted">
        A proposta põe arames nas bordas da fachada e dos vãos e junto às juntas verticais, e
        intermediários para a distância não passar de {formatMm(max)} (distância máxima entre
        taliscas, do perfil). Arames travados nunca são movidos nem removidos; o que você cria ou
        move à mão fica travado.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={propose}>
          {plan ? 'Propor de novo' : 'Propor arames'}
        </Button>
        {plan && (
          <>
            <Button onClick={() => void apply()}>Aplicar proposta</Button>
            <Button variant="ghost" onClick={() => setProposal(null)}>
              Descartar
            </Button>
          </>
        )}
      </div>
      <ErrorText>{error}</ErrorText>
      {plan && <PlanSummary plan={plan} />}
    </Card>
  );
}

function PlanSummary({ plan }: { plan: WirePlan }) {
  const sobre = plan.acrescentar.filter((p) => p.sobreVao).length;
  return (
    <div className="space-y-1 text-sm" aria-live="polite">
      <p>
        {plural(plan.manter.length, 'arame mantido', 'arames mantidos')} (já na posição proposta ou
        travados) · {plural(plan.acrescentar.length, 'arame a criar', 'arames a criar')} ·{' '}
        {plural(plan.remover.length, 'arame a remover', 'arames a remover')}
      </p>
      {plan.pontosPerdidos > 0 && (
        <p className="text-attention">
          Atenção: remover esses arames apaga {plural(plan.pontosPerdidos, 'medida', 'medidas')}.
        </p>
      )}
      {sobre > 0 && (
        <p className="text-attention">
          Em cima de vão: {plural(sobre, 'arame', 'arames')}. A distância máxima não permitiu
          evitar.
        </p>
      )}
    </div>
  );
}
