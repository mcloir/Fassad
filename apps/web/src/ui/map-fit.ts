/**
 * Tamanho do mapa na área disponível (elevação com zoom). Função pura: a tela mede a área e desenha o
 * resultado. O mapa pode ser esticado na horizontal para caber melhor as etiquetas (pedido do dono), até
 * `MAX_STRETCH` vezes a proporção real; o zoom multiplica largura e altura juntas.
 */

/** Quanto o mapa pode ser mais largo do que a proporção real da fachada no ajuste. */
export const MAX_STRETCH = 2.5;
/** Limites do zoom sobre o ajuste (1 = ajustado à área). */
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 6;
export const ZOOM_STEP = 1.25;

/** Margens ao redor do mapa desenhado (px): eixo dos pavimentos, rótulo dos arames, folga das etiquetas. */
export const MAP_GUTTER = { left: 80, top: 24, right: 36, bottom: 12 } as const;

export interface Size {
  w: number;
  h: number;
}

/**
 * Maior mapa que cabe inteiro na área (`area` em px, já com as margens fora), esticado na horizontal até
 * `MAX_STRETCH`, e multiplicado por `zoom`. Sem área ou fachada com tamanho zero devolve 0 × 0.
 */
export function fitMapSize(
  area: Size,
  facade: { widthMm: number; heightMm: number },
  zoom = 1,
): Size {
  const availW = area.w - MAP_GUTTER.left - MAP_GUTTER.right;
  const availH = area.h - MAP_GUTTER.top - MAP_GUTTER.bottom;
  if (!(availW > 0 && availH > 0 && facade.widthMm > 0 && facade.heightMm > 0))
    return { w: 0, h: 0 };
  const ratio = facade.widthMm / facade.heightMm; // largura / altura reais
  const h = Math.min(availH, availW / ratio);
  const w = Math.min(availW, h * ratio * MAX_STRETCH);
  const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  return { w: Math.round(w * z), h: Math.round(h * z) };
}

/** Zoom seguinte (`dir` +1 amplia, −1 reduz), dentro dos limites. */
export const stepZoom = (zoom: number, dir: 1 | -1): number =>
  Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, dir > 0 ? zoom * ZOOM_STEP : zoom / ZOOM_STEP));
