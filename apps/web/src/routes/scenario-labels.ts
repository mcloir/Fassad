import { GAP, type GapKind } from '@fassad/core';

/** Rótulo e padrão (traço e hachura) de cada lacuna: a cor nunca é a única informação. */
export const GAP_STYLE: Record<
  GapKind,
  { label: string; dash: string | undefined; hatch: boolean }
> = {
  [GAP.cutMissing]: { label: 'Corte não marcado', dash: '10 6', hatch: true },
  [GAP.meshMissing]: { label: 'Tela não marcada', dash: '3 5', hatch: true },
  [GAP.outOfRange]: { label: 'Acima do máximo total', dash: undefined, hatch: true },
  [GAP.cutExtra]: { label: 'Corte sobrando', dash: '10 6', hatch: false },
  [GAP.meshExtra]: { label: 'Tela sobrando', dash: '3 5', hatch: false },
};

export const ORIGIN_LABEL = {
  levantamento: 'a partir do levantamento',
  duplicado: 'duplicado',
  sugestao: 'sugestão de plano ótimo',
} as const;
