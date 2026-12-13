/**
 * Guardas do repositório público (ADR 0003, revisão do Defender): nenhum arquivo de projeto fora
 * de samples/ e a CSP rígida do app continua no lugar.
 */
import { execFileSync, spawnSync } from 'node:child_process';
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

  it('samples/ só rastreia as amostras sintéticas da lista nominal', () => {
    const allowed = [
      'samples/levantamento-com-erros.csv',
      'samples/levantamento-sintetico.csv',
      'samples/levantamento-sintetico.xlsx',
      'samples/projeto-sintetico.fassad.json',
    ];
    const inSamples = tracked().filter((f) => f.startsWith('samples/'));
    expect(inSamples.filter((f) => !allowed.includes(f))).toEqual([]);
  });

  it('arquivo novo em samples/ é ignorado pelo git até entrar na lista nominal', () => {
    for (const name of ['novo.csv', 'novo.xlsx', 'novo.dxf', 'novo.pdf', 'novo.fassad.json']) {
      const r = spawnSync('git', ['check-ignore', '-q', `samples/${name}`]);
      expect(r.status, name).toBe(0);
    }
  });

  it('formatos de modelo 3D e CAD são ignorados pelo git (nada de projeto real por engano)', () => {
    const exts = [
      'obj',
      'mtl',
      'ifc',
      'ifczip',
      'ifcxml',
      'skp',
      'skb',
      'stl',
      'fbx',
      'dae',
      '3ds',
      '3dm',
      'gltf',
      'glb',
      'blend',
      'dgn',
      'step',
      'stp',
      'iges',
      'rvt',
      'ply',
    ];
    for (const ext of exts) {
      const r = spawnSync('git', ['check-ignore', '-q', `modelo.${ext}`]);
      expect(r.status, ext).toBe(0);
    }
    expect(tracked().filter((f) => new RegExp(`\\.(${exts.join('|')})$`, 'i').test(f))).toEqual([]);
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

  it('fflate: só importações nominais síncronas (as assíncronas usam Worker por blob:)', () => {
    const allowedProd = new Set(['Inflate', 'zipSync', 'strFromU8', 'strToU8']);
    const allowedTest = new Set([...allowedProd, 'unzipSync']);
    const offenders: string[] = [];
    for (const file of tracked().filter((f) => /^(apps|packages)\/.*\.(ts|tsx)$/.test(f))) {
      const isTest = /\.test\.tsx?$/.test(file);
      const source = readFileSync(file, 'utf8');
      for (const m of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'fflate'/g)) {
        const names = m[1]!.split(',').map((n) => n.trim().replace(/^type\s+/, ''));
        for (const name of names.filter(Boolean)) {
          if (!(isTest ? allowedTest : allowedProd).has(name)) offenders.push(`${file}: ${name}`);
        }
      }
      if (/from\s*'fflate'/.test(source) && !/import\s*\{[^}]*\}\s*from\s*'fflate'/.test(source)) {
        offenders.push(`${file}: importação que não é nominal`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('a CSP nunca libera blob: para script ou worker', () => {
    const config = readFileSync('apps/web/vite.config.ts', 'utf8');
    const directives = [...config.matchAll(/"((?:script|worker)-src[^"]*)"/g)].map((m) => m[1]!);
    expect(directives.length).toBeGreaterThan(0);
    expect(directives.filter((d) => d.includes('blob:'))).toEqual([]);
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
