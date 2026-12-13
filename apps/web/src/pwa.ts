/** O que o registro precisa do ambiente (injetável para teste). */
export interface OfflineEnv {
  prod: boolean;
  serviceWorker?:
    { register(url: string, options: { scope: string }): Promise<unknown> } | undefined;
  onLoad(listener: () => void): void;
}

/**
 * Registro do service worker (ADR 0012): só no build de produção e só quando o navegador tem
 * suporte. Falha de registro não afeta o app (continua online normalmente).
 */
export function registerOffline(
  env: OfflineEnv = {
    prod: import.meta.env.PROD,
    serviceWorker: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
    onLoad: (listener) => window.addEventListener('load', listener),
  },
): void {
  const sw = env.serviceWorker;
  if (!env.prod || !sw) return;
  env.onLoad(() => {
    sw.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}
