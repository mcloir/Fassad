import type { Plugin } from 'vite';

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

/** Grava a CSP como meta no HTML do build (o dev usa só os cabeçalhos). */
export function cspPlugin(csp: string): Plugin {
  return {
    name: 'fassad-csp',
    apply: 'build',
    transformIndexHtml: (html) => injectCspMeta(html, csp),
  };
}
