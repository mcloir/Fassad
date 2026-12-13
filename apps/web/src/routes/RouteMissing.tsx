import { Card, Empty, PageHeader } from '../ui/kit';

/** Tela de projeto ou fachada que ainda carrega ou não existe: cabeçalho com volta e aviso. */
export function RouteMissing({
  title,
  back,
  loading,
  message,
  loadingMessage = 'Carregando…',
}: {
  title: string;
  back: string;
  loading: boolean;
  message: string;
  loadingMessage?: string;
}) {
  return (
    <>
      <PageHeader title={title} back={back} />
      <Card>
        <Empty>{loading ? loadingMessage : message}</Empty>
      </Card>
    </>
  );
}
