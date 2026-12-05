const tsPlugin = require('@typescript-eslint/eslint-plugin');
const prettierRecommended = require('eslint-plugin-prettier/recommended');
const globals = require('globals');

module.exports = [
  { ignores: ['eslint.config.js', 'dist/**', 'node_modules/**', 'prisma/generated/**'] },
  ...tsPlugin.configs['flat/recommended'],
  prettierRecommended,
  {
    files: ['**/*.ts'],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node, ...globals.jest },
    },
    rules: {
      // Existing code predates linting; keep these as warnings so CI passes
      // with 0 errors, and tighten to "error" as the code is cleaned up.
      // Was in typescript-eslint 6 recommended; version 8 no longer includes it.
      'no-loss-of-precision': 'error',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { caughtErrors: 'none' }],
      '@typescript-eslint/no-require-imports': ['warn', { allowAsImport: true }],
      '@typescript-eslint/no-empty-object-type': 'warn',
      '@typescript-eslint/no-unsafe-function-type': 'warn',
      '@typescript-eslint/no-wrapper-object-types': 'warn',
      '@typescript-eslint/no-unused-expressions': 'warn',
      // endOfLine auto: the repo has mixed CRLF/LF (Windows checkouts).
      'prettier/prettier': ['warn', { endOfLine: 'auto' }],
    },
  },
];
