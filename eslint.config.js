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
