import { useNavigate } from 'react-router';
import { summarize } from '@fassad/core';
import { Button, Card, Empty, ErrorText, PageHeader } from '../ui/kit';
import { formatCount } from '../ui/units';
import { useProjects } from '../state/projects';

/**
 * Conferência obrigatória antes de gravar um projeto importado (ADR 0003): mostra só contagens e
 * avisa que o arquivo é de origem externa. Nada é gravado sem o botão "Importar projeto".
 */
export function ImportReviewPage() {
  const navigate = useNavigate();
  const pending = useProjects((s) => s.pendingImport);
  const setPendingImport = useProjects((s) => s.setPendingImport);
  const create = useProjects((s) => s.create);
  const error = useProjects((s) => s.error);

  const cancel = () => {
    setPendingImport(null);
    void navigate('/');
  };
  const confirm = async () => {
    if (!pending) return;
    const id = await create(pending);
    if (!id) return;
    setPendingImport(null);
    void navigate(`/projetos/${id}`);
  };

  if (!pending) {
    return (
      <>
        <PageHeader title="Importar projeto" back="/" />
        <Card>
          <Empty>Nenhum arquivo para conferir. Escolha o arquivo na tela de projetos.</Empty>
        </Card>
      </>
    );
  }
  const s = summarize(pending);
  const rows: Array<[string, number]> = [
    ['Fachadas', s.fachadas],
    ['Pavimentos', s.pavimentos],
    ['Arames', s.arames],
    ['Pontos', s.pontos],
    ['Pontos com medida', s.pontosMedidos],
    ['Vãos', s.vaos],
    ['Cenários', pending.cenarios.length],
  ];
  return (
    <>
      <PageHeader title="Importar projeto" back="/" />
      <Card className="space-y-3">
        <h2>Confira antes de importar</h2>
        <p className="text-sm text-attention">
          Este arquivo veio de fora do app. Importe só arquivos de origem conhecida: as medidas dele
          passam a valer para os cálculos.
        </p>
        <p className="text-sm">
          Nome do projeto no arquivo: <span className="font-semibold">{pending.nome}</span>
        </p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
          {rows.map(([label, n]) => (
            <div key={label} className="flex justify-between gap-2 border-b border-line py-1">
              <dt className="text-slate-600 dark:text-slate-300">{label}</dt>
              <dd className="tabular-nums font-medium">{formatCount(n)}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          O projeto entra como cópia nova: nenhum projeto existente é substituído. Se já houver um
          projeto com o mesmo nome, a cópia recebe “(cópia)” no nome.
        </p>
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void confirm()}>Importar projeto</Button>
          <Button variant="secondary" onClick={cancel}>
            Cancelar
          </Button>
        </div>
      </Card>
    </>
  );
}
