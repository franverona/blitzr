import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // Agent worktrees are full checkouts, with their own copy of every test.
    exclude: [...configDefaults.exclude, '.claude/worktrees/**'],
  },
  resolve: {
    alias: {
      '@': import.meta.dirname,
    },
  },
})
