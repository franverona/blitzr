---
paths:
  - package.json
  - pnpm-workspace.yaml
  - .nvmrc
  - next.config.ts
  - scripts/setup-stockfish.mjs
  - .github/workflows/ci.yml
  - .github/dependabot.yml
  - .github/smoke/**
---

# Toolchain, dependencies and CI

- **Install scripts:** `pnpm-workspace.yaml`'s `allowBuilds` lists the only dependencies pnpm may
  run install scripts for: `unrs-resolver` (behind `eslint-config-next`). `better-sqlite3` is
  `false`: it ships a prebuilt binary, and building it would need node-gyp for nothing. A new
  dependency that builds on install needs adding.
- **Stockfish:** `public/stockfish/` comes from our own `postinstall`
  (`scripts/setup-stockfish.mjs`), and `pnpm build` runs it again: Vercel restores a cached
  `node_modules`, so its install skips `postinstall` and the deploy would have no engine.
- **Node** is 22.18+ (`.nvmrc`, `engines`, the `preinstall` guard). `engines` is `^22.18.0`, not
  `>=`, or Vercel would follow it to the next major. `@types/node` stays on the same major, so tsc
  rejects APIs Node 22 lacks; Dependabot ignores its majors. CI's `node-floor` job runs on exactly
  22.18.0, since `.nvmrc` tracks the newest 22.x. Bump all of them together.
- **CI** (`.github/workflows/ci.yml`) also smoke-tests `pnpm start`. A page that throws still
  answers 200 (`loading.tsx` streams), so it greps the server log for `⨯`. It loads every `lib/`
  file a script imports under plain Node, whose type stripping rejects enums, parameter properties
  and imports without `.ts` (all of which tsc allows). The `node-floor` job reruns install, tests
  and those imports on Node 22.18.0. The smoke test seeds rows for the pages it checks (a vision
  miss, a symbol run, an analyzed game): a page whose data path needs rows needs a seed
  (`.github/smoke/seed.mjs`) and a `check` (`.github/smoke/pages.sh`). The `libsql` job runs the
  same pages against a libsql-server container (`TURSO_DATABASE_URL`), so seeds keep numbers as
  SQL literals (the libSQL client binds a JS number as REAL).
- **Dependabot** never auto-merges the `framework` group (`dependabot.yml`), whose list
  `dependabot-automerge.yml` repeats for ungrouped security updates: a 0.x data-layer package
  (`kysely`, `@libsql/client`) or a new one goes in all three lists.
