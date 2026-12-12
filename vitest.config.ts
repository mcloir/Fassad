import { defineConfig } from 'vitest/config';

// Pisos de cobertura por pacote (linhas). O núcleo de cálculo exige 90%.
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.ts', 'tests/**/*.test.ts'],
    coverage: {
      include: ['packages/core/src/**'],
      thresholds: { 'packages/core/src/**': { lines: 90 } },
    },
  },
});
