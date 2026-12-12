import { buildFormLayout, formPdf } from '@fassad/forms';
import { useState } from 'react';
import type { Project } from '@fassad/core';
import { Button, Card, ErrorText, LinkButton } from '../ui/kit';
import { downloadFile } from '../ui/file';

/** Nome neutro do formulário emitido (sem nome de obra, fachada nem projeto). */
const formFileName = (index: number) =>
  `fassad-formulario-${String(index + 1).padStart(2, '0')}.pdf`;

/** Formulário de campo em PDF por fachada e importação da foto preenchida (ADR 0010). */
export function FormCard({ project }: { project: Project }) {
  const [error, setError] = useState('');
  const withWires = project.fachadas.filter((f) => f.arames.length > 0 && f.pavimentos.length > 0);
  const emit = (facadeId: string, index: number) => {
    const facade = project.fachadas.find((f) => f.id === facadeId);
    if (!facade) return;
    const layout = buildFormLayout({ projectId: project.id, facade, profile: project.perfil });
    if (!layout.ok) return setError(layout.error);
    setError('');
    downloadFile(formFileName(index), formPdf(layout.pages), 'application/pdf');
  };
  return (
    <Card className="space-y-3">
      <h2>Formulário de campo (PDF)</h2>
      <p className="text-sm">
        Folhas A4 para a equipe de obra preencher à mão: a distância de cada arame ao anterior e as
        medidas de cada arame por pavimento. Depois, fotografe as folhas e importe aqui; nada é
        gravado antes da sua conferência.
      </p>
      {withWires.length === 0 ? (
        <p className="text-sm ui-muted">
          Cadastre arames e pavimentos de uma fachada para emitir o formulário.
        </p>
      ) : (
        <ul className="space-y-2">
          {withWires.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.nome}</span>
              <Button variant="secondary" onClick={() => emit(f.id, project.fachadas.indexOf(f))}>
                Baixar formulário
              </Button>
              <LinkButton to={`/projetos/${project.id}/fachadas/${f.id}/formulario`}>
                Importar foto
              </LinkButton>
            </li>
          ))}
        </ul>
      )}
      <ErrorText>{error}</ErrorText>
      <p className="text-xs ui-muted">
        O PDF leva o nome da fachada e dos pavimentos no corpo da folha, nunca no nome do arquivo.
        Guarde-o como o próprio projeto.
      </p>
    </Card>
  );
}
