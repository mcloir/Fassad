/**
 * Cores fixas, fora dos temas (permitidas pelo guarda `no-hardcoded-colors.test.ts`).
 * Só para o que precisa de um significado universal em qualquer tema.
 */

/**
 * Mapa de calor de espessura (ADR 0028, pedido do dono): vermelho no mais fino, âmbar no meio, verde no
 * mais espesso. Fixas porque nem todo tema tem verde e vermelho na paleta. O mm nos marcadores e a legenda
 * com a escala dizem o mesmo que a cor.
 */
export const HEAT_COLORS = {
  thin: '#c8372d',
  mid: '#e0a800',
  thick: '#2f9e4f',
} as const;

/** Relevo (medição − referência): vermelho para protuberância (negativo), verde para reentrância (positivo). */
export const RELIEF_COLORS = { protrusion: HEAT_COLORS.thin, recess: HEAT_COLORS.thick } as const;

/** Tendência de um índice (quadro de valores): verde melhorou, vermelho piorou; a seta e o sinal repetem. */
export const TREND_COLORS = { good: HEAT_COLORS.thick, bad: HEAT_COLORS.thin } as const;
