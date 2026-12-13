/* Service worker do Fassad (ADR 0012). Guarda só os arquivos do app, listados no build; nunca
 * dados de projeto (que ficam no IndexedDB, fora do alcance do cache). Nada é guardado depois da
 * instalação: o que não está na lista passa direto para a rede. Os dois marcadores
 * abaixo (versão e lista) são trocados pelo plugin do build. */
const VERSION = '__VERSION__';
const CACHE = `fassad-app-${VERSION}`;
// eslint-disable-next-line no-undef
const ASSETS = __ASSETS__;
const KNOWN = new Set(ASSETS);
const SHELL = '/index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('fassad-app-') && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  const isAsset = KNOWN.has(path);
  const isPage = req.mode === 'navigate';
  if (!isAsset && !isPage) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(isAsset ? path : SHELL);
      if (hit) return hit;
      try {
        return await fetch(req);
      } catch {
        return (await cache.match(SHELL)) ?? Response.error();
      }
    }),
  );
});
