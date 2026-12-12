/**
 * Aviso entre abas da mesma origem (ADR 0003): quem grava ou exclui um projeto anuncia; as outras
 * abas recarregam do IndexedDB, que passa de novo pelo esquema. A mensagem não leva dado de projeto.
 */
export type SyncMessage = { tipo: 'gravado' | 'excluido'; id: string; revisao: number };

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('fassad');

export const announce = (m: SyncMessage) => channel?.postMessage(m);

export function onRemoteChange(handler: (m: SyncMessage) => void) {
  channel?.addEventListener('message', (event: MessageEvent<SyncMessage>) => handler(event.data));
}
