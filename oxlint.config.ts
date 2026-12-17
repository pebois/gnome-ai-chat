import { defineConfig } from 'oxlint'

export default defineConfig({
  plugins: ['eslint', 'typescript', 'oxc'],
  categories: {
    correctness: 'error'
  },
  options: {
    typeAware: true
  },
  overrides: [{ files: ['src/test/**/*.ts'], rules: { 'typescript/no-floating-promises': 'off' } }],
  rules: {
    curly: ['error', 'all'],
    'no-control-regex': 'off',
    'no-unused-private-class-members': 'off',
    'typescript/no-meaningless-void-operator': 'off',
    'typescript/no-useless-default-assignment': 'off',
    'arrow-body-style': ['error', 'always'],
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['./*', '../*'],
            message: 'Relative imports are not allowed. Please use the "@/..." path alias instead.'
          }
        ]
      }
    ],
    'typescript/no-explicit-any': 'warn',
    'typescript/no-floating-promises': 'warn',
    'typescript/no-misused-promises': ['error', { checksVoidReturn: false }],

    'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }]
  },
  ignorePatterns: [
    'dist/**',
    'node_modules/**',
    '.flatpak-builder/**',
    '.flatpak-builddir/**',
    '.flatpak-repo/**',
    '.worktrees/**',
    'extension/*.js',
    'scripts/**'
  ]
})
