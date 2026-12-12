/**
 * Guardas do repositório público (ADR 0003, revisão do Defender): nenhum arquivo de projeto fora
 * de samples/ e a CSP rígida do app continua no lugar.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const tracked = () =>
  execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);

describe('repositório', () => {
  it('nenhum arquivo de projeto do Fassad rastreado fora de samples/', () => {
    const outside = tracked().filter(
      (f) => f.endsWith('.fassad.json') && !f.startsWith('samples/'),
    );
    expect(outside).toEqual([]);
  });

  it('nenhum DXF, DWG, PDF ou planilha rastreado fora de samples/', () => {
    const outside = tracked().filter(
      (f) => /\.(dwg|dxf|pdf|xlsx?|xlsm|csv)$/i.test(f) && !f.startsWith('samples/'),
    );
    expect(outside).toEqual([]);
  });

  it('nenhum caractere invisível de direção de texto no código (trojan source)', () => {
    const bidi = /[\u202A-\u202E\u2066-\u2069]/;
    const offenders = tracked().filter(
      (f) => /\.(ts|tsx|js|mjs|json|md|html|css)$/.test(f) && bidi.test(readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('a CSP do app só permite a própria origem, sem rede para fora', () => {
    const config = readFileSync('apps/web/vite.config.ts', 'utf8');
    expect(config).toContain(`"default-src 'self'"`);
    expect(config).toContain(`"connect-src 'self'"`);
    expect(config).toContain(`"object-src 'none'"`);
    expect(config).not.toMatch(/https?:\/\//);
    // Nem no dev a página pode ser posta em moldura (clickjacking).
    expect(config.match(/"frame-ancestors 'none'"/g)).toHaveLength(2);
    expect(config).toContain(`'X-Frame-Options': 'DENY'`);
  });

  it('a página do app não carrega script nem estilo de fora', () => {
    const html = readFileSync('apps/web/index.html', 'utf8');
    expect(html).not.toMatch(/<(script|link)[^>]+(src|href)="(https?:)?\/\//i);
  });
});
