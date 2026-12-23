import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { NextConfig } from 'next'

const timeZone = process.env.BLITZR_TIME_ZONE ?? ''
if (timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
  } catch {
    throw new Error(`BLITZR_TIME_ZONE "${timeZone}" isn't an IANA time zone (e.g. Europe/Madrid)`)
  }
}

// Which migrations this build has: a Turso database already on them skips them (migrate.ts).
const migrationsHash = createHash('sha256')
  .update(readFileSync('lib/db/sqlite/migrate.ts'))
  .digest('hex')

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3'],
  // Inlined into client components too, which render dates on the server and again on hydration.
  env: { BLITZR_TIME_ZONE: timeZone, BLITZR_MIGRATIONS_HASH: migrationsHash },
  // CLAUDE.md already points agents at node_modules/next/dist/docs/, and Dependabot handles
  // upgrades: don't write AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // A framed page could be clicked into deleting a game: its requests carry our own Origin. The
  // Content-Security-Policy (with frame-ancestors) is set per request in proxy.ts, for its nonce.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ]
  },
}

export default nextConfig
