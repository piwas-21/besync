module.exports = {
  parser: '@typescript-eslint/parser',
  parserOptions: { sourceType: 'module' },
  plugins: ['@typescript-eslint'],
  extends: [
    'plugin:@typescript-eslint/recommended',
    'plugin:prettier/recommended',
  ],
  root: true,
  env: { node: true, jest: true },
  ignorePatterns: ['.eslintrc.js', 'dist', 'node_modules', 'prisma/generated'],
  rules: {
    // Existing code predates linting; keep these as warnings so CI passes
    // with 0 errors, and tighten to "error" as the code is cleaned up.
    '@typescript-eslint/no-explicit-any': 'warn',
    '@typescript-eslint/no-unused-vars': 'warn',
    '@typescript-eslint/no-var-requires': 'warn',
    '@typescript-eslint/ban-types': 'warn',
    // endOfLine auto: the repo has mixed CRLF/LF (Windows checkouts).
    'prettier/prettier': ['warn', { endOfLine: 'auto' }],
  },
};
