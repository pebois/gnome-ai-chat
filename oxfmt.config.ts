import { defineConfig } from 'oxfmt'

export default defineConfig({
  useTabs: false,
  tabWidth: 2,
  printWidth: 140,
  semi: false,
  singleQuote: true,
  arrowParens: 'always',
  trailingComma: 'none',
  ignorePatterns: [
    'dist/**',
    'node_modules/**',
    '.flatpak-builder/**',
    '.flatpak-builddir/**',
    '.flatpak-repo/**',
    '.worktrees/**',
    'extension/*.js',
    'scripts/**',
    'package-lock.json',
    '*.md',
    '*.xml',
    '*.json'
  ]
})
