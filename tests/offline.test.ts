import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { registerOffline, type OfflineEnv } from '../apps/web/src/pwa';
import { injectCspMeta } from '../apps/web/csp-plugin';
import { buildServiceWorker } from '../apps/web/precache-plugin';

const template = readFileSync(new URL('../apps/web/sw-template.js', import.meta.url), 'utf8');

type Handler = (event: unknown) => void;

/** Executa o service worker numa "self" falsa e devolve os manipuladores e o cache simulado. */
function load(assets: string[], online = true) {
  const handlers: Record<string, Handler> = {};
  const stores = new Map<string, Map<string, Response>>();
  const fetched: string[] = [];
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const s = stores.get(name)!;
      return {
        addAll: async (list: string[]) => list.forEach((p) => s.set(p, new Response(`corpo ${p}`))),
        match: async (p: string) => s.get(p),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
  };
  const self = {
    location: { origin: 'https://app.test' },
    addEventListener: (type: string, h: Handler) => (handlers[type] = h),
    clients: { claim: async () => undefined },
  };
  const fetchFn = async (req: { url: string }) => {
    fetched.push(req.url);
    if (!online) throw new Error('offline');
    return new Response('rede');
  };
  const code = buildServiceWorker(template, assets, 'v1');
  new Function('self', 'caches', 'fetch', 'Response', 'URL', code)(
    self,
    caches,
    fetchFn,
    Response,
    URL,
  );
  const run = async (type: string, event: Record<string, unknown>) => {
    let pending: Promise<unknown> = Promise.resolve();
    handlers[type]!({
      ...event,
      waitUntil: (p: Promise<unknown>) => (pending = p),
      respondWith: (p: Promise<unknown>) => (pending = Promise.resolve(p)),
    });
    return pending;
  };
  return { run, stores, fetched, handlers };
}

const req = (url: string, over: Record<string, unknown> = {}) => ({
  request: { url: `https://app.test${url}`, method: 'GET', mode: 'cors', ...over },
});

describe('service worker (ADR 0012)', () => {
  const assets = ['/index.html', '/assets/app-abc.js', '/favicon.svg'];

  it('a instalação guarda só a lista do app (mais a raiz), com nome de cache versionado', async () => {
    const sw = load(assets);
    await sw.run('install', {});
    expect([...sw.stores.keys()]).toEqual(['fassad-app-v1']);
    expect([...sw.stores.get('fassad-app-v1')!.keys()].sort()).toEqual(['/', ...assets].sort());
  });

  it('arquivo do app sai do cache; outros caminhos, métodos e origens não são interceptados', async () => {
    const sw = load(assets);
    await sw.run('install', {});
    const hit = (await sw.run('fetch', req('/assets/app-abc.js'))) as Response;
    expect(await hit.text()).toBe('corpo /assets/app-abc.js');
    let intercepted = false;
    for (const r of [
      req('/api/projeto/123'),
      req('/assets/app-abc.js', { method: 'POST' }),
      { request: { url: 'https://outro.test/assets/app-abc.js', method: 'GET', mode: 'cors' } },
    ]) {
      sw.handlers.fetch!({ ...r, respondWith: () => (intercepted = true) });
    }
    expect(intercepted).toBe(false);
    expect(sw.fetched).toEqual([]);
  });

  it('navegação offline recebe a página do app; nada novo é guardado depois da instalação', async () => {
    const sw = load(assets, false);
    await sw.run('install', {});
    const nav = (await sw.run(
      'fetch',
      req('/projetos/x/fachadas/y', { mode: 'navigate' }),
    )) as Response;
    expect(await nav.text()).toBe('corpo /index.html');
    expect(sw.stores.get('fassad-app-v1')!.size).toBe(assets.length + 1);
  });

  it('a ativação apaga só caches antigos do app', async () => {
    const sw = load(assets);
    await sw.run('install', {});
    sw.stores.set('fassad-app-velho', new Map());
    sw.stores.set('de-outro-app', new Map());
    await sw.run('activate', {});
    expect([...sw.stores.keys()].sort()).toEqual(['de-outro-app', 'fassad-app-v1']);
  });

  it('o gerador recusa caminho fora do padrão (nunca injeta texto livre no script)', () => {
    expect(() => buildServiceWorker(template, ['/a"];alert(1);["'], 'v')).toThrow();
    expect(() => buildServiceWorker(template, ['https://x.test/a.js'], 'v')).toThrow();
    expect(buildServiceWorker(template, ['/a.js'], 'v 1!')).toContain("'v1'");
  });

  it('manifesto existe e é instalável', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('../apps/web/public/manifest.webmanifest', import.meta.url), 'utf8'),
    );
    expect(manifest).toMatchObject({ display: 'standalone', start_url: '/', lang: 'pt-BR' });
  });

  it('registerOffline: só registra em produção e com suporte; falha de registro é engolida', async () => {
    const calls: string[] = [];
    const run = (env: Partial<OfflineEnv>) => {
      let load: () => void = () => undefined;
      registerOffline({ prod: true, onLoad: (l) => (load = l), ...env });
      load();
    };
    const sw = {
      register: (url: string, o: { scope: string }) => {
        calls.push(`${url}|${o.scope}`);
        return Promise.reject(new Error('falhou'));
      },
    };
    run({ prod: false, serviceWorker: sw });
    run({ serviceWorker: undefined });
    expect(calls).toEqual([]);
    run({ serviceWorker: sw });
    await Promise.resolve();
    expect(calls).toEqual(['/sw.js|/']);
  });
});

describe('CSP também no HTML do build', () => {
  const csp = "default-src 'self'; script-src 'self'; frame-ancestors 'none'; object-src 'none'";

  it('injeta a meta sem frame-ancestors e sem unsafe-inline', () => {
    const html = injectCspMeta('<html><head><title>x</title></head></html>', csp);
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("script-src 'self'");
    expect(html).not.toContain('frame-ancestors');
    expect(html).not.toContain('unsafe-inline');
  });

  it('recusa política com aspas ou ângulos (não quebra o atributo)', () => {
    expect(() => injectCspMeta('<head>', 'default-src "x"')).toThrow();
  });
});
