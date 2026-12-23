import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { forcedMateWithin } from '@/lib/forcedMate'
import { getStrings } from '@/lib/i18n/strings'
import { lineAfterMove, type MateProblem } from '@/lib/mateProblems'
import { refutationReply, refuteWrongMove } from '@/lib/puzzleRefutation'
import { BUNDLED_MATES } from '@/lib/puzzleSet'

function refute(problem: Pick<MateProblem, 'fen' | 'mateIn' | 'saves'>, san: string) {
  const move = new Chess(problem.fen).move(san)
  return refuteWrongMove(problem, 0, move.after, move.to)
}

describe('refuteWrongMove', () => {
  // Ra8# is the mate.
  const backRank = { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', mateIn: 1 }

  it('says a quiet move in a mate in one is no check', () => {
    expect(refute(backRank, 'Ra7')).toEqual({ kind: 'noCheck' })
  })

  it.each([
    ['capture', '6k1/1b3ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8', 'Bxa8'],
    ['king', '6k1/5pp1/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8', 'Kh7'],
    ['block', '6k1/3r1ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8', 'Rd8'],
    // A discovered check: the reply takes the bishop, not the knight that moved.
    ['other', '2r4k/7p/8/4N3/8/2B5/8/K5R1 w - - 0 1', 'Nd7', 'Rxc3'],
  ])('answers a check in a mate in one (%s)', (how, fen, san, reply) => {
    expect(refute({ fen, mateIn: 1 }, san)).toMatchObject({
      kind: 'escape',
      how,
      mateIn: 0,
      reply: { san: reply },
    })
  })

  it('spots stalemate and too little material', () => {
    expect(refute({ fen: '7k/8/8/6Q1/8/8/8/K7 w - - 0 1', mateIn: 2 }, 'Qg6')).toEqual({
      kind: 'stalemate',
    })
    expect(refute({ fen: '7k/8/8/8/8/8/1r6/K7 w - - 0 1', mateIn: 2 }, 'Kxb2')).toEqual({
      kind: 'draw',
    })
  })

  it('claims nothing about a move that forces mate as well', () => {
    // After Kg2 both king moves allow Rb8#.
    expect(refute({ fen: '6k1/R7/8/8/8/8/8/1R4K1 w - - 0 1', mateIn: 2 }, 'Kg2')).toBeNull()
  })

  it('claims nothing when the search is too big', () => {
    const fen = 'k7/8/8/8/QQQQQQQ1/8/8/qqqq2K1 w - - 0 1'
    const wrong = new Chess(fen).moves({ verbose: true })[0]
    const started = performance.now()
    const result = refuteWrongMove({ mateIn: 9 }, 0, wrong.after, wrong.to)
    expect(result).toBeNull()
    expect(performance.now() - started).toBeLessThan(2_000)
  })

  it('plays the mate a defence puzzle allows', () => {
    const problem = BUNDLED_MATES.find((p) => p.id === 20119)!
    expect(refute(problem, 'e1=Q')).toMatchObject({
      kind: 'mated',
      immediate: true,
      reply: { san: 'Rf5#' },
    })
  })

  // Deterministic spread over every kind and length, checked with chess.js's public API and the
  // separate search in lib/forcedMate.ts.
  it('only makes true claims about bundled puzzles', () => {
    const groups = Map.groupBy(BUNDLED_MATES, (p) => `${p.saves ? 'defend' : 'mate'} ${p.mateIn}`)
    expect(groups.size).toBe(5)
    for (const [group, problems] of groups) {
      let explained = 0
      const sampled = 30
      for (let i = 0; i < sampled; i++) {
        const problem = problems[Math.floor((i * problems.length) / sampled)]
        const ply = problem.saves ? 0 : (i % problem.mateIn) * 2
        const chess = new Chess(problem.fen)
        for (const san of problem.moves.slice(0, ply)) chess.move(san)
        const wrong = chess
          .moves({ verbose: true })
          .filter((m) => !lineAfterMove(problem, ply, m.san))
        const move = wrong[(i * 7919) % wrong.length]
        const label = `${group} #${problem.id} ply ${ply}: ${move.san}`

        const result = refuteWrongMove(problem, ply, move.after, move.to)
        if (!result) continue
        explained++
        const after = new Chess(move.after)
        const reply = refutationReply(result)
        if (reply) {
          expect(after.moves(), label).toContain(reply.san)
          after.move(reply.san)
          expect(after.fen(), label).toBe(reply.fen)
        }
        if (result.kind === 'noCheck') {
          expect(after.isCheck(), label).toBe(false)
          expect(ply, label).toBe(problem.moves.length - 1)
        } else if (result.kind === 'escape') {
          expect(result.mateIn, label).toBe(problem.mateIn - 1 - ply / 2)
          expect(forcedMateWithin(after.fen(), result.mateIn), label).not.toBe(true)
        } else if (result.kind === 'mated' && result.immediate) {
          expect(after.isCheckmate(), label).toBe(true)
        } else if (result.kind === 'mated') {
          for (const { after: fen } of after.moves({ verbose: true })) {
            expect(forcedMateWithin(fen, problem.mateIn - 1), label).toBe(true)
          }
        }
      }
      expect(explained, group).toBeGreaterThan(sampled * 0.9)
    }
  }, 60_000)
})

describe('refutation text', () => {
  const text = getStrings().puzzles.refutation
  const reply = { san: 'Kg7', fen: '', from: 'g8', to: 'g7' }

  it('names the reply, formatted, and what it cost', () => {
    expect(text({ kind: 'escape', how: 'king', mateIn: 0, reply }, (san) => `<${san}>`)).toBe(
      'The king escapes with <Kg7>.',
    )
    expect(text({ kind: 'escape', how: 'king', mateIn: 1, reply }, (san) => san)).toBe(
      "After Kg7 you can't mate next move.",
    )
  })
})
