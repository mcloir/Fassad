/**
 * Textos e papéis das classes de espessura, usados em todas as telas (mapa, legenda, inspeção,
 * quantitativos): a mesma classe tem sempre o mesmo nome, a mesma cor e a mesma hachura.
 */
import type { CSSProperties } from 'react';
import { KIND, type InspectKind, type ThicknessClass } from '@fassad/core';

export const CLASS_LABEL: Record<ThicknessClass, string> = {
  cut: 'Corte',
  'single-layer': 'Camada única',
  'layers-with-mesh': 'Camadas com tela de reforço',
  'out-of-range': 'Fora do admissível',
};

export const CLASS_HINT: Record<ThicknessClass, string> = {
  cut: 'Espessura abaixo do mínimo: cortar ou desbastar a base, ou rever o plano de acabamento.',
  'single-layer': 'Dentro do admissível para uma camada, sem tela (salvo zona de projeto).',
  'layers-with-mesh': 'Duas camadas, com tela de reforço no trecho.',
  'out-of-range': 'Acima do máximo total: exige decisão do projetista.',
};

/** Mesmo rótulo do vão em todas as telas. */
export const OPENING_LABEL = 'Vãos (fora da área revestível)';

export const KIND_LABEL: Record<InspectKind, string> = {
  ...CLASS_LABEL,
  'no-data': 'Sem dado',
  opening: OPENING_LABEL,
};

/** Hachura que acompanha a cor: a cor nunca é a única informação (docs/design.md). */
export type Hatch = 'none' | 'diagonal' | 'cross' | 'vertical' | 'dots' | 'outline';

export interface KindStyle {
  kind: (typeof KIND)[keyof typeof KIND];
  label: string;
  /** Série do tema (1 a 5) que dá a cor, ou null para neutro. */
  series: 1 | 2 | 3 | 4 | null;
  hatch: Hatch;
}

/** Ordem da legenda e dos quantitativos. Séries pelo papel fixo do guia (seção 3). */
export const KIND_STYLES: readonly KindStyle[] = [
  { kind: KIND.cut, label: CLASS_LABEL.cut, series: 2, hatch: 'diagonal' },
  { kind: KIND.single, label: CLASS_LABEL['single-layer'], series: 1, hatch: 'none' },
  { kind: KIND.mesh, label: CLASS_LABEL['layers-with-mesh'], series: 3, hatch: 'cross' },
  { kind: KIND.out, label: CLASS_LABEL['out-of-range'], series: 4, hatch: 'vertical' },
  { kind: KIND.noData, label: KIND_LABEL['no-data'], series: null, hatch: 'dots' },
  { kind: KIND.opening, label: OPENING_LABEL, series: null, hatch: 'outline' },
];

/** Estilo CSS (tokens) de um amostrador de legenda, com a mesma hachura do mapa. */
export function swatchStyle(s: KindStyle): CSSProperties {
  const base = s.series ? `var(--color-series-${s.series})` : 'var(--color-slate-200)';
  // Cor do texto herdada: escura no claro e clara no escuro (a hachura nunca some no fundo).
  const ink = 'currentColor';
  const lines = (angle: number) =>
    `repeating-linear-gradient(${angle}deg, ${ink} 0 1px, transparent 1px 5px)`;
  const image: Record<Hatch, string | undefined> = {
    none: undefined,
    diagonal: lines(45),
    vertical: `repeating-linear-gradient(90deg, ${ink} 0 3px, transparent 3px 6px)`,
    cross: `${lines(45)}, ${lines(-45)}`,
    dots: `radial-gradient(${ink} 1px, transparent 1.5px)`,
    outline: undefined,
  };
  return {
    backgroundColor: s.hatch === 'outline' ? 'transparent' : base,
    backgroundImage: image[s.hatch],
    backgroundSize: s.hatch === 'dots' ? '6px 6px' : undefined,
    border: `1px solid ${s.hatch === 'outline' ? ink : 'var(--color-line)'}`,
  };
}
