/**
 * Aplica a elevação interpretada do desenho (ADR 0007) a uma fachada. Pavimento novo de mesma cota e
 * altura que um existente (tolerância 1 mm) reaproveita o existente, com nome e medidas; o resto dos
 * pavimentos e os pontos deles somem, e quem chama mostra a contagem antes de confirmar.
 */
import type { LayoutOk } from './drawing';
import type { Facade, Floor } from './model';

type Ok = LayoutOk;

const TOL_MM = 1;

export interface LayoutImpact {
  /** Pavimentos existentes sem correspondente no desenho (serão removidos). */
  pavimentosRemovidos: number;
  /** Pontos medidos que se perdem: nos pavimentos removidos e nos arames fora da nova largura. */
  pontosPerdidos: number;
  /** Arames fora da nova largura (serão removidos). */
  aramesRemovidos: number;
  /** Vãos, zonas de tela e juntas atuais que o desenho substitui. */
  vaosSubstituidos: number;
  zonasSubstituidas: number;
  juntasSubstituidas: number;
}

function matchFloors(facade: Facade, layout: Ok): Array<Floor | null> {
  const used = new Set<string>();
  return layout.pavimentos.map((nf) => {
    const hit = facade.pavimentos.find(
      (p) =>
        !used.has(p.id) &&
        Math.abs(p.cotaMm - nf.cotaMm) <= TOL_MM &&
        Math.abs(p.alturaMm - nf.alturaMm) <= TOL_MM,
    );
    if (hit) used.add(hit.id);
    return hit ?? null;
  });
}

/** O que a aplicação perde, sem alterar nada. */
export function layoutImpact(facade: Facade, layout: Ok): LayoutImpact {
  const kept = new Set(
    matchFloors(facade, layout)
      .filter((p): p is Floor => p !== null)
      .map((p) => p.id),
  );
  const gone = new Set(facade.arames.filter((a) => a.xMm > layout.larguraMm).map((a) => a.id));
  const lost = facade.pontos.filter((pt) => !kept.has(pt.pavimentoId) || gone.has(pt.arameId));
  return {
    pavimentosRemovidos: facade.pavimentos.length - kept.size,
    pontosPerdidos: lost.length,
    aramesRemovidos: gone.size,
    vaosSubstituidos: facade.vaos.length,
    zonasSubstituidas: facade.zonasTela.length,
    juntasSubstituidas: facade.juntasVerticaisMm.length,
  };
}

/** Fachada com largura, pavimentos, vãos, juntas e zonas do desenho; `newId` gera identificadores. */
export function applyLayout(facade: Facade, layout: Ok, newId: () => string): Facade {
  const matched = matchFloors(facade, layout);
  const pavimentos: Floor[] = layout.pavimentos.map((nf, i) => {
    const old = matched[i];
    return {
      id: old?.id ?? newId(),
      nome: old?.nome ?? `Pavimento ${i + 1}`,
      cotaMm: nf.cotaMm,
      alturaMm: nf.alturaMm,
    };
  });
  const floorIds = new Set(pavimentos.map((p) => p.id));
  const arames = facade.arames.filter((a) => a.xMm <= layout.larguraMm);
  const wireIds = new Set(arames.map((a) => a.id));
  return {
    ...facade,
    larguraMm: layout.larguraMm,
    pavimentos,
    arames,
    pontos: facade.pontos.filter((pt) => floorIds.has(pt.pavimentoId) && wireIds.has(pt.arameId)),
    vaos: layout.vaos.map((v) => ({ id: newId(), nome: v.nome, poligono: v.poligono })),
    juntasVerticaisMm: layout.juntasMm,
    zonasTela: layout.zonasTela.map((z) => ({ id: newId(), nome: z.nome, poligono: z.poligono })),
  };
}
