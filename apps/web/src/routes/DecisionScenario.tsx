import { useEffect, useRef, useState } from 'react';
import {
  entryOrDefault,
  newScenario,
  putScenario,
  putScenarioFacade,
  uniqueName,
  type Facade,
  type Project,
  type Scenario,
} from '@fassad/core';
import { Button, Card, CardTitle, ErrorText, Field, Input, Select } from '../ui/kit';
import { newId } from '../state/ids';
import { useProjects } from '../state/projects';
import type { Decision } from './useDecision';

/** O cenário com o estado de trabalho desta fachada (Δ, ponto crítico e cortes por ponto); áreas e ajustes por pavimento ficam. */
function withWork(sc: Scenario, facade: Facade, d: Decision): Scenario {
  const entry = { ...entryOrDefault(sc, facade.id), deltaMm: d.delta };
  delete entry.pontoCritico;
  delete entry.cortesPontos;
  delete entry.registro;
  return putScenarioFacade(sc, {
    ...entry,
    ...(d.critical ? { pontoCritico: d.critical } : {}),
    ...(d.otherCuts.length > 0 ? { cortesPontos: d.otherCuts } : {}),
    ...(d.log.length > 0 ? { registro: d.log } : {}),
  });
}

/** Cenário ativo da aba Decisão: abrir, salvar como novo e atualizar (sempre manual). */
export function ScenarioCard({
  project,
  facade,
  d,
}: {
  project: Project;
  facade: Facade;
  d: Decision;
}) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState('');
  const [error, setError] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const needsNew = d.dirty && !d.scenario;
  // Mexeu na Medição: leva o usuário ao campo de nome do novo cenário.
  useEffect(() => {
    if (needsNew) nameRef.current?.focus();
  }, [needsNew]);
  const hasFloorAdjust = (d.entry?.deltasPavimento ?? []).some((x) => x.deltaMm !== 0);
  const saveNew = async () => {
    const label = uniqueName(
      nome.trim() || 'Cenário',
      project.cenarios.map((c) => c.nome),
    );
    const id = newId();
    const sc = withWork(newScenario(project, { id, nome: label }), facade, d);
    if (await update((p, now) => putScenario(p, sc, now))) {
      setNome('');
      setError('');
      d.loadScenario(id);
    } else setError('Não foi possível salvar o cenário.');
  };
  const saveCurrent = async () => {
    if (!d.scenario) return;
    const sc = withWork(d.scenario, facade, d);
    if (!(await update((p, now) => putScenario(p, sc, now)))) setError('Não foi possível salvar.');
  };
  return (
    <Card className="space-y-2 p-3">
      <CardTitle>Cenário</CardTitle>
      <Field label="Cenário ativo">
        <Select
          value={d.scenario?.id ?? ''}
          onChange={(e) => d.loadScenario(e.target.value || null)}
        >
          <option value="">Medição (levantamento, não editável)</option>
          {project.cenarios.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Select>
      </Field>
      {d.dirty && (
        <p className="text-sm text-attention">
          {d.scenario
            ? 'Alterações não salvas neste cenário.'
            : 'A Medição nunca é alterada. Dê um nome e salve estas mudanças como um novo cenário.'}
        </p>
      )}
      {hasFloorAdjust && (
        <p className="text-xs ui-muted">
          Este cenário tem ajustes por pavimento; eles valem nos quantitativos, mas não no mapa
          desta tela.
        </p>
      )}
      <Button
        variant="secondary"
        disabled={!d.scenario || !d.dirty}
        onClick={() => void saveCurrent()}
      >
        Atualizar este cenário
      </Button>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[10rem] flex-1">
          <Field label="Nome do novo cenário">
            <Input
              ref={nameRef}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={120}
            />
          </Field>
        </div>
        <Button
          variant={d.dirty && !d.scenario ? 'primary' : 'secondary'}
          onClick={() => void saveNew()}
        >
          Salvar como cenário
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
