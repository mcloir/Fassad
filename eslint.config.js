import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// Dados e testes ficam fora dos limites de tamanho: são extensos por natureza.
const SEM_LIMITE_DE_TAMANHO = ['**/*.test.*'];

export default tseslint.config(
  { ignores: ['**/dist', '**/coverage', '**/node_modules', 'evidencias'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  // Código do app e do núcleo (ADR 0003, revisão do Defender): nada de console (dados de projeto
  // não vão para log), nada de Math.random (ids reais com crypto.randomUUID) e nada de HTML cru.
  {
    files: ['apps/*/src/**', 'packages/*/src/**'],
    ignores: SEM_LIMITE_DE_TAMANHO,
    rules: {
      'no-console': 'error',
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use crypto.randomUUID() (ids) ou o gerador com semente (dados sintéticos).',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Texto do usuário ou de arquivo é sempre exibido como texto.',
        },
      ],
    },
  },
  // Scripts de linha de comando falam no terminal.
  { files: ['scripts/**'], rules: { 'no-console': 'off' } },
  // Limites de código de produção (ADR 0001). Linhas úteis: vazias e comentários não contam.
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    ignores: SEM_LIMITE_DE_TAMANHO,
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': [
        'error',
        { max: 100, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
      complexity: ['error', 20],
    },
  },
);
