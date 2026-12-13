import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Arquivos de `public/` (planos, sem subpastas) que também entram no cache; não passam pelo bundle. */
const publicFiles = () =>
  readdirSync(new URL('./public/', import.meta.url))
    .filter((n) => /^[\w.-]+$/.test(n) && n !== 'sw.js')
    .sort()
    .map((n) => `/${n}`);

/** Mapas de código não vão para o cache offline. */
const isSourceMap = (name: string) => name.endsWith('.map');

/** Texto do service worker: o modelo com a lista de arquivos e a versão. Só caminhos do próprio app. */
export function buildServiceWorker(
  template: string,
  assets: readonly string[],
  version: string,
): string {
  const unique = [...new Set(['/', '/index.html', ...assets])].sort();
  if (unique.some((a) => !/^\/[\w./-]*$/.test(a)))
    throw new Error('Caminho inválido na lista de cache.');
  return template
    .replace('__ASSETS__', JSON.stringify(unique))
    .replace('__VERSION__', version.replace(/[^\w]/g, ''));
}

/** Gera `sw.js` no build com a lista exata dos arquivos do app (nomes com hash) e a versão pelo conteúdo. */
export function precachePlugin(): Plugin {
  return {
    name: 'fassad-precache',
    apply: 'build',
    generateBundle(_options, bundle) {
      const template = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
      const hash = createHash('sha256');
      const assets: string[] = [];
      for (const [name, item] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        if (isSourceMap(name)) continue;
        assets.push(`/${name}`);
        hash.update(name).update(item.type === 'chunk' ? item.code : String(item.source));
      }
      for (const f of publicFiles()) {
        assets.push(f);
        hash.update(readFileSync(new URL(`./public${f}`, import.meta.url)));
      }
      const version = hash.digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: buildServiceWorker(template, assets, version),
      });
    },
  };
}
