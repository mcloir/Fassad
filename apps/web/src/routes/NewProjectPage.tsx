import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { LIMITS, newProject } from '@fassad/core';
import { Button, Card, ErrorText, Field, Input, PageHeader } from '../ui/kit';
import { useProjects } from '../state/projects';

export function NewProjectPage() {
  const navigate = useNavigate();
  const create = useProjects((s) => s.create);
  const storeError = useProjects((s) => s.error);
  const [nome, setNome] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return setError('Informe o nome do projeto.');
    setError('');
    const id = await create(newProject({ id: 'novo', nome, now: new Date() }));
    if (id) void navigate(`/projetos/${id}`);
  };

  return (
    <>
      <PageHeader title="Novo projeto" back="/" />
      <Card>
        <form className="space-y-3" onSubmit={(e) => void submit(e)} noValidate>
          <Field
            label="Nome do projeto"
            hint="Como você identifica o projeto neste app. Fica no arquivo exportado."
          >
            <Input
              value={nome}
              maxLength={LIMITS.nome}
              autoFocus
              onChange={(e) => setNome(e.target.value)}
            />
          </Field>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            O projeto começa com o perfil de parâmetros de exemplo; confira-o com a norma e o
            projeto antes de usar os resultados.
          </p>
          <ErrorText>{error || storeError}</ErrorText>
          <Button type="submit">Criar projeto</Button>
        </form>
      </Card>
    </>
  );
}
