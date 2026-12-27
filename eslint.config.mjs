import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import prettier from 'eslint-config-prettier'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Disables ESLint rules that conflict with Prettier — must be last.
  prettier,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Vendored engine assets copied by scripts/setup-stockfish.mjs.
    'public/stockfish/**',
    // Agent worktrees are full checkouts.
    '.claude/worktrees/**',
  ]),
])

export default eslintConfig
