import type { MeshQuantity } from '@fassad/core';
import { Card } from '../ui/kit';
import { formatM, formatM2 } from '../ui/units';

/** Quantitativo de tela (ADR 0008): fontes, transpasse e perda, rolos. Os mesmos números em toda tela. */
export function MeshCard({ mesh, title }: { mesh: MeshQuantity; title: string }) {
  const rows: Array<[string, string]> = [
    ['Camadas com tela (classificação)', formatM2(mesh.classificacaoM2)],
    ['Zonas de tela de projeto (DXF e faixas do perfil)', formatM2(mesh.projetoM2)],
    ['Áreas de tela desenhadas', formatM2(mesh.desenhadaM2)],
    ['Área líquida de tela (união, sem dupla contagem)', formatM2(mesh.liquidaM2)],
    ['Com transpasse e perda', formatM2(mesh.brutaM2)],
    [
      'Rolo: metros lineares',
      mesh.metrosLineares === null
        ? 'defina a largura do rolo'
        : formatM(mesh.metrosLineares * 1000),
    ],
    ['Rolos', mesh.rolos === null ? 'defina o comprimento do rolo' : String(mesh.rolos)],
  ];
  return (
    <Card className="space-y-3">
      <h2>{title}</h2>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt>{k}</dt>
            <dd className="text-right tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {mesh.faltando.length > 0 && (
        <p className="text-sm text-attention">
          Faltam no perfil: {mesh.faltando.join(', ')}. Sem eles, o fator correspondente não se
          aplica.
        </p>
      )}
      <p className="text-xs ui-muted">
        Uma célula coberta por duas fontes conta uma vez; vãos nunca entram. O afastamento entre
        telas é lido como transpasse (a confirmar).
      </p>
    </Card>
  );
}
