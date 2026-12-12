import { describe, expect, it } from 'vitest';

/**
 * Guarda das cores (CLAUDE.md, "Comunicação visual"): nenhuma cor escrita à mão fora de
 * `ui/theme.ts` (tokens dos temas) e `ui/fixed-colors.ts` (constantes nomeadas e comentadas).
 * Testes ficam de fora. Se falhar: troque a cor por token do tema, por `useChartColors()` ou por
 * uma constante em `ui/fixed-colors.ts`.
 */

// Caminhos relativos a este arquivo (ui/). Só estes dois podem conter cor literal.
const ALLOWED = new Set(['./theme.ts', './fixed-colors.ts']);
const HARDCODED = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/;
const TEST_FILE = /\.test\.tsx?$/;

const sources = import.meta.glob('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('cores escritas à mão', () => {
  it('a varredura enxerga o código de produção', () => {
    expect(Object.keys(sources)).toContain('./theme.ts');
    expect(Object.keys(sources)).toContain('../App.tsx');
  });

  it('nenhum arquivo de produção fora da allowlist tem hex, rgb(), rgba(), hsl() ou hsla()', () => {
    const offenders = Object.entries(sources)
      .filter(([path, code]) => !ALLOWED.has(path) && !TEST_FILE.test(path) && HARDCODED.test(code))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
