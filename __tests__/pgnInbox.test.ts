import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { listInboxFiles } from '@/lib/pgnInbox'

describe('listInboxFiles', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('lists only Chess.com exports, and nothing when unset', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blitzr-inbox-'))
    for (const name of ['chess_com_games_2026-11-20.pgn', 'other.pgn', 'chess_com_games_x.txt'])
      fs.writeFileSync(path.join(dir, name), '')
    vi.stubEnv('BLITZR_PGN_INBOX', dir)
    expect(await listInboxFiles()).toEqual([path.join(dir, 'chess_com_games_2026-11-20.pgn')])
    vi.stubEnv('BLITZR_PGN_INBOX', '')
    expect(await listInboxFiles()).toEqual([])
    fs.rmSync(dir, { recursive: true })
  })
})
