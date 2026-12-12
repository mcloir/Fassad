import { useMemo, useState, type FormEvent } from 'react';
import {
  evaluateFacade,
  facadeCellCap,
  GAP_KINDS,
  putScenario,
  putScenarioFacade,
  SurfaceBudgetError,
  entryOrDefault,
  type Facade,
  type Project,
  type Scenario,
} from '@fassad/core';
import { Button, Card, ErrorText, Field, Input, LinkButton } from '../ui/kit';
import { parseDecimal } from '../ui/format';
import { formatM2 } from '../ui/units';
import { useProjects } from '../state/projects';
import { GAP_STYLE } from './scenario-labels';

const mmText = (v: number) => String(v).replace('.', ',');

/** Resumo das lacunas de uma fachada num cenário: o que o levantamento exige e a decisão não cobre. */
export function GapSummary({
  project,
  facade,
  scenario,
}: {
  project: Project;
  facade: Facade;
  scenario: Scenario | null;
}) {
  const result = useMemo(() => {
    try {
      const cap = facadeCellCap(project.fachadas.length);
      return evaluateFacade(facade, scenario, project.perfil, cap).gaps;
    } catch (e) {
      if (e instanceof SurfaceBudgetError) return e.message;
      throw e;
    }
  }, [project, facade, scenario]);
  if (typeof result === 'string') return <ErrorText>{result}</ErrorText>;
  const rows = GAP_KINDS.filter((k) => result.areaM2[k] > 0);
  if (rows.length === 0) {
    return (
      <p className="text-sm text-positive">
        Sem lacunas: a decisão cobre o que o levantamento exige.
      </p>
    );
  }
  return (
    <ul className="space-y-1 text-sm">
      {rows.map((k) => (
        <li key={k} className="flex justify-between gap-3">
          <span>{GAP_STYLE[k].label}</span>
          <span className="tabular-nums">{formatM2(result.areaM2[k])}</span>
        </li>
      ))}
    </ul>
  );
}

/** Δ da fachada e ajuste por pavimento, num cenário. */
export function ScenarioFacadeCard({
  project,
  scenario,
  facade,
}: {
  project: Project;
  scenario: Scenario;
  facade: Facade;
}) {
  const update = useProjects((s) => s.update);
  const entry = entryOrDefault(scenario, facade.id);
  const [delta, setDelta] = useState(mmText(entry.deltaMm));
  const [floors, setFloors] = useState(() =>
    Object.fromEntries(
      facade.pavimentos.map((p) => [
        p.id,
        mmText(entry.deltasPavimento.find((d) => d.pavimentoId === p.id)?.deltaMm ?? 0),
      ]),
    ),
  );
  const [error, setError] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const deltaMm = parseDecimal(delta);
    const adjustments = facade.pavimentos.map(
      (p) => [p.id, parseDecimal(floors[p.id] ?? '0')] as const,
    );
    if (deltaMm === null || adjustments.some(([, v]) => v === null)) {
      return setError('Informe os deslocamentos em mm (pode ser negativo, com vírgula).');
    }
    setError('');
    const deltasPavimento = adjustments
      .filter(([, v]) => v !== 0)
      .map(([pavimentoId, v]) => ({ pavimentoId, deltaMm: v! }));
    await update((p, now) => {
      const sc = p.cenarios.find((c) => c.id === scenario.id);
      if (!sc) return p;
      const cur = entryOrDefault(sc, facade.id);
      return putScenario(p, putScenarioFacade(sc, { ...cur, deltaMm, deltasPavimento }), now);
    });
  };
  return (
    <Card className="space-y-3">
      <h3>Fachada {facade.nome}</h3>
      <form className="space-y-3" onSubmit={(e) => void save(e)} noValidate>
        <Field
          label="Deslocamento do plano de acabamento (mm)"
          hint="Positivo avança o plano para fora (mais espessura); negativo recua. t' = t + Δ."
        >
          <Input inputMode="decimal" value={delta} onChange={(e) => setDelta(e.target.value)} />
        </Field>
        <details>
          <summary className="min-h-control cursor-pointer text-sm leading-[var(--spacing-control)]">
            Ajuste por pavimento (somado ao da fachada)
          </summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {facade.pavimentos.map((p) => (
              <Field key={p.id} label={`${p.nome} (mm)`}>
                <Input
                  inputMode="decimal"
                  value={floors[p.id] ?? '0'}
                  onChange={(e) => setFloors({ ...floors, [p.id]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        </details>
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="secondary">
            Aplicar deslocamento
          </Button>
          <LinkButton
            to={`/projetos/${project.id}/cenarios/${scenario.id}/fachadas/${facade.id}/areas`}
            variant="secondary"
          >
            Áreas do cenário
          </LinkButton>
        </div>
      </form>
      <h4 className="text-sm font-semibold">Lacunas contra o levantamento</h4>
      <GapSummary project={project} facade={facade} scenario={scenario} />
    </Card>
  );
}
