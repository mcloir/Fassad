import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  facadeHeightMm,
  LIMITS,
  putFacade,
  removeFacade,
  type Facade,
  type Project,
} from '@fassad/core';
import { Button, Card, Columns, ErrorText, Field, Input, LinkButton, PageHeader } from '../ui/kit';
import { formatMm, parseDecimal } from '../ui/format';
import { formatM, mToField, parseMToMm, plural } from '../ui/units';
import { useProjects } from '../state/projects';
import { useOpenProject } from './useOpenProject';
import { RouteMissing } from './RouteMissing';
import { FloorsCard } from './FloorsCard';
import { MeasurementPointsCard } from './MeasurementPointsCard';
import { WiresCard } from './WiresCard';
import { WiresProposalCard } from './WiresProposalCard';

function FacadeCard({ project, facade }: { project: Project; facade: Facade }) {
  const update = useProjects((s) => s.update);
  const [nome, setNome] = useState(facade.nome);
  const [largura, setLargura] = useState(mToField(facade.larguraMm));
  const [partida, setPartida] = useState(facade.partidaMm === null ? '' : String(facade.partidaMm));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const larguraMm = parseMToMm(largura);
    const partidaMm = partida.trim() === '' ? null : parseDecimal(partida);
    if (!nome.trim()) return setError('Informe o nome da fachada.');
    if (larguraMm === null || larguraMm <= 0) return setError('Informe a largura em metros.');
    if (partida.trim() !== '' && (partidaMm === null || partidaMm <= 0)) {
      return setError('O valor de partida precisa ser um número maior que zero, em mm.');
    }
    setError('');
    const next = { ...facade, nome: nome.trim(), larguraMm, partidaMm };
    if (await update((p, now) => putFacade(p, next, now))) setSaved(true);
  };

  return (
    <Card>
      <form className="space-y-3" onSubmit={(e) => void save(e)} noValidate>
        <h2>Dados da fachada</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nome">
            <Input value={nome} maxLength={LIMITS.nome} onChange={(e) => setNome(e.target.value)} />
          </Field>
          <Field label="Largura (m)">
            <Input
              inputMode="decimal"
              value={largura}
              onChange={(e) => setLargura(e.target.value)}
            />
          </Field>
          <Field
            label="Valor de partida (mm)"
            hint={`Vazio: usa o padrão do perfil (${formatMm(project.perfil.partida.padraoMm)}).`}
          >
            <Input
              inputMode="decimal"
              value={partida}
              onChange={(e) => setPartida(e.target.value)}
            />
          </Field>
        </div>
        <ErrorText>{error}</ErrorText>
        <div className="flex items-center gap-3">
          <Button type="submit" variant="secondary">
            Salvar dados da fachada
          </Button>
          {saved && <span className="text-sm text-positive">Salvo.</span>}
        </div>
      </form>
    </Card>
  );
}

function DeleteCard({ project, facade }: { project: Project; facade: Facade }) {
  const navigate = useNavigate();
  const update = useProjects((s) => s.update);
  const del = async () => {
    const measured = facade.pontos.filter((p) => p.medidaMm !== null).length;
    const what = measured > 0 ? ` e ${plural(measured, 'medida', 'medidas')}` : '';
    if (!window.confirm(`Excluir a fachada "${facade.nome}"${what}? Isso não pode ser desfeito.`)) {
      return;
    }
    if (await update((p, now) => removeFacade(p, facade.id, now))) {
      void navigate(`/projetos/${project.id}`);
    }
  };
  return (
    <Card className="space-y-2">
      <h2>Excluir fachada</h2>
      <p className="text-xs ui-muted">
        Remove a fachada, os pavimentos, os arames e as medidas dela deste projeto.
      </p>
      <Button variant="danger" onClick={() => void del()}>
        Excluir fachada
      </Button>
    </Card>
  );
}

export function FacadePage() {
  const { projectId, facadeId } = useParams();
  const { project, loading } = useOpenProject(projectId);
  const storeError = useProjects((s) => s.error);
  const notice = useProjects((s) => s.notice);
  const facade = project?.fachadas.find((f) => f.id === facadeId);
  const back = project ? `/projetos/${project.id}` : '/';

  if (!project || !facade) {
    return (
      <RouteMissing
        title="Fachada"
        back={back}
        loading={loading}
        message="Fachada não encontrada neste projeto."
      />
    );
  }
  return (
    <>
      <PageHeader
        title={`Fachada ${facade.nome}`}
        back={back}
        action={
          <div className="flex flex-wrap gap-2">
            <LinkButton
              to={`/projetos/${project.id}/fachadas/${facade.id}/levantamento`}
              variant="secondary"
            >
              Digitar medidas
            </LinkButton>
            <LinkButton
              to={`/projetos/${project.id}/fachadas/${facade.id}/mapa`}
              variant="secondary"
            >
              Ver mapa
            </LinkButton>
            <LinkButton
              to={`/projetos/${project.id}/fachadas/${facade.id}/dxf`}
              variant="secondary"
            >
              Importar DXF
            </LinkButton>
            <LinkButton
              to={`/projetos/${project.id}/fachadas/${facade.id}/areas`}
              variant="secondary"
            >
              Áreas
            </LinkButton>
          </div>
        }
      />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {project.nome} · {formatM(facade.larguraMm)} × {formatM(facadeHeightMm(facade))} ·{' '}
        {plural(facade.pavimentos.length, 'pavimento', 'pavimentos')}
      </p>
      {notice && <p className="text-sm text-attention">{notice}</p>}
      <ErrorText>{storeError}</ErrorText>
      <Columns>
        <FacadeCard
          key={`${facade.nome}|${facade.larguraMm}|${facade.partidaMm}`}
          project={project}
          facade={facade}
        />
        <FloorsCard facade={facade} />
        <MeasurementPointsCard facade={facade} />
        <WiresProposalCard project={project} facade={facade} />
        <WiresCard facade={facade} />
        <DeleteCard project={project} facade={facade} />
      </Columns>
    </>
  );
}
