import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Arquivos de `public/` que também entram no cache (não passam pelo bundle). */
const PUBLIC_FILES = ['/favicon.svg', '/manifest.webmanifest'];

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

/** Insere a CSP como meta no HTML (sem frame-ancestors, que meta não suporta): vale mesmo em host que não repete os cabeçalhos. */
export function injectCspMeta(html: string, csp: string): string {
  const policy = csp
    .split(';')
    .map((d) => d.trim())
    .filter((d) => d && !d.startsWith('frame-ancestors'))
    .join('; ');
  if (/[<>"]/.test(policy)) throw new Error('CSP inválida para meta.');
  return html.replace(
    '<head>',
    `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
  );
}

/** Gera `sw.js` no build com a lista exata dos arquivos do app (nomes com hash) e a versão pelo conteúdo. */
export function precachePlugin(csp: string): Plugin {
  return {
    name: 'fassad-precache',
    apply: 'build',
    transformIndexHtml: (html) => injectCspMeta(html, csp),
    generateBundle(_options, bundle) {
      const template = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
      const hash = createHash('sha256');
      const assets: string[] = [];
      for (const [name, item] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        assets.push(`/${name}`);
        hash.update(name).update(item.type === 'chunk' ? item.code : String(item.source));
      }
      for (const f of PUBLIC_FILES) {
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
