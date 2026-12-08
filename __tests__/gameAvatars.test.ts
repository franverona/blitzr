import { describe, expect, it } from 'vitest'
import { avatarAccount } from '@/lib/gameAvatars'
import { parseManualGame } from '@/lib/manualGame'

const pgn = (event: string, site = '[Site "Chess.com"]\n') => `[Event "${event}"]
${site}[Date "2026.08.10"]
[White "Hans"]
[Black "fverona"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1`

describe('avatarAccount', () => {
  it('asks for the bot account behind a "Play vs Bot" name, and mine as a player', () => {
    const game = parseManualGame(pgn('Play vs Bot'), 'fverona')
    expect(avatarAccount(game, 'white')).toEqual({ username: 'Hans', bot: true })
    expect(avatarAccount(game, 'black')).toEqual({ username: 'fverona', bot: false })
  })

  it('looks up real opponents as players', () => {
    const game = parseManualGame(pgn('Live Chess'), 'fverona')
    expect(avatarAccount(game, 'white')).toEqual({ username: 'Hans', bot: false })
  })

  it('skips games pasted from elsewhere, Lichess games and practice bots', () => {
    const elsewhere = parseManualGame(pgn('Club night', ''), 'fverona')
    expect(avatarAccount(elsewhere, 'white')).toBeNull()
    const game = parseManualGame(pgn('Live Chess'), 'fverona')
    expect(avatarAccount({ ...game, site: 'lichess' }, 'white')).toBeNull()
    const practice = { ...game, archiveYm: 'practice', practiceOf: { gameId: 'g', ply: 3 } }
    expect(avatarAccount(practice, 'white')).toBeNull()
    expect(avatarAccount(practice, 'black')).toEqual({ username: 'fverona', bot: false })
  })
})
