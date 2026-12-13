/**
 * Registro do service worker (ADR 0012): só no build de produção e só quando o navegador tem
 * suporte. Falha de registro não afeta o app (continua online normalmente).
 */
export function registerOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}
