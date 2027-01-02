import { describe, expect, it } from 'vitest'
import {
  buildOpeningFamilies,
  ecoFamilyLabel,
  openingFamilyLabel,
  openingFamilyLabels,
} from '@/lib/openings'
import type { Game } from '@/lib/types'

function makeGame(overrides: Partial<Game>): Game {
  return {
    id: Math.random().toString(36).slice(2),
    url: '',
    pgn: '',
    movesSan: [],
    initialFen: '',
    finalFen: null,
    timeControl: '180',
    timeClass: 'blitz',
    rules: 'chess',
    rated: true,
    endTime: 0,
    whiteUsername: 'me',
    whiteRating: null,
    whiteResult: 'win',
    blackUsername: 'opp',
    blackRating: null,
    blackResult: 'checkmated',
    myColor: 'white',
    myResult: 'win',
    isMine: true,
    ecoCode: 'C50',
    ecoName: 'Italian Game: 3...Bc5',
    ecoUrl: null,
    archiveYm: '2023-11',
    site: 'chesscom',
    createdAt: '',
    ...overrides,
  }
}

describe('ecoFamilyLabel', () => {
  it('strips the move list after the colon', () => {
    expect(ecoFamilyLabel('Italian Game: 3...Bc5')).toBe('Italian Game')
  })

  it('returns the whole string when there is no colon', () => {
    expect(ecoFamilyLabel('Italian Game')).toBe('Italian Game')
  })
})

describe('openingFamilyLabels', () => {
  it("names each ECO code by its most common label, whichever site's game it is", () => {
    const chesscom = { ecoCode: 'B23', ecoName: 'Closed Sicilian Defense Grand Prix Attack' }
    const lichess = {
      ecoCode: 'B23',
      ecoName: 'Sicilian Defense: Closed Variation, Grand Prix Attack',
    }
    const games = [makeGame(chesscom), makeGame(lichess), makeGame(lichess)]
    const labels = openingFamilyLabels(games)
    expect(labels.get('B23')).toBe('Sicilian Defense')
    expect(games.map((g) => openingFamilyLabel(g, labels))).toEqual([
      'Sicilian Defense',
      'Sicilian Defense',
      'Sicilian Defense',
    ])
  })

  it("falls back to the game's own name, then unknown, without a labelled code", () => {
    const labels = openingFamilyLabels([])
    expect(openingFamilyLabel(makeGame({ ecoCode: null, ecoName: 'Italian Game' }), labels)).toBe(
      'Italian Game',
    )
    expect(openingFamilyLabel(makeGame({ ecoCode: null, ecoName: null }), labels, 'en')).toBe(
      'Unknown opening',
    )
  })
})

describe('buildOpeningFamilies', () => {
  it('aggregates games under their ECO code, with per-color scores', () => {
    const games = [
      makeGame({ ecoCode: 'C50', myColor: 'white', myResult: 'win' }),
      makeGame({ ecoCode: 'C50', myColor: 'white', myResult: 'draw' }),
      makeGame({ ecoCode: 'C50', myColor: 'black', myResult: 'loss' }),
    ]

    const [family] = buildOpeningFamilies(games)
    expect(family.ecoCode).toBe('C50')
    expect(family.games).toBe(3)
    expect(family.wins).toBe(1)
    expect(family.draws).toBe(1)
    expect(family.losses).toBe(1)
    expect(family.whiteGames).toBe(2)
    expect(family.whiteScore).toBeCloseTo(0.75)
    expect(family.blackGames).toBe(1)
    expect(family.blackScore).toBeCloseTo(0)
  })

  it("averages the accuracy of a family's analyzed games", () => {
    const analyzed = makeGame({ ecoCode: 'C50' })
    const other = makeGame({ ecoCode: 'C50' })
    const unanalyzed = makeGame({ ecoCode: 'C50' })
    const accuracy = (value: number) => ({ accuracy: value, mistakes: 0, blunders: 0 })
    const [family] = buildOpeningFamilies([analyzed, other, unanalyzed], {
      [analyzed.id]: accuracy(80),
      [other.id]: accuracy(70),
    })
    expect(family.analyzedGames).toBe(2)
    expect(family.avgAccuracy).toBe(75)
    expect(buildOpeningFamilies([unanalyzed])[0].avgAccuracy).toBeNull()
  })

  it('averages the eval after move 12 per family and line, over the games that have one', () => {
    const bc5 = makeGame({ ecoName: 'Italian Game: 3...Bc5' })
    const nf6 = makeGame({ ecoName: 'Italian Game: 3...Nf6' })
    const short = makeGame({ ecoName: 'Italian Game: 3...Nf6' })
    const other = makeGame({ ecoCode: 'B20', ecoName: 'Sicilian Defense' })
    const [family, sicilian] = buildOpeningFamilies(
      [bc5, nf6, short, other],
      {},
      { [bc5.id]: -180, [nf6.id]: 0 },
    )
    expect(family).toMatchObject({ openingEvalGames: 2, avgOpeningEvalCp: -90 })
    const line = family.lines.find((l) => l.ecoName === 'Italian Game: 3...Nf6')
    expect(line).toMatchObject({ games: 2, openingEvalGames: 1, avgOpeningEvalCp: 0 })
    expect(sicilian).toMatchObject({ openingEvalGames: 0, avgOpeningEvalCp: null })
  })

  it('counts coach games in the number of games only', () => {
    const own = makeGame({ ecoCode: 'C50', myResult: 'loss' })
    const coach = makeGame({ ecoCode: 'C50', myResult: 'win', timeClass: 'coach' })
    const onlyCoach = makeGame({ ecoCode: 'B20', myResult: 'win', timeClass: 'coach' })
    const [family, sicilian] = buildOpeningFamilies(
      [own, coach, onlyCoach],
      { [coach.id]: { accuracy: 90, mistakes: 0, blunders: 0 } },
      { [own.id]: -50, [coach.id]: 700 },
    )
    const expected = {
      games: 2,
      wins: 0,
      losses: 1,
      whiteGames: 1,
      whiteScore: 0,
      avgAccuracy: null,
      avgOpeningEvalCp: -50,
    }
    expect(family).toMatchObject(expected)
    expect(family.lines[0]).toMatchObject(expected)
    expect(sicilian).toMatchObject({ games: 1, wins: 0, whiteGames: 0, avgOpeningEvalCp: null })
  })

  it('nests distinct named lines under their shared ECO code', () => {
    const games = [
      makeGame({ ecoCode: 'C50', ecoName: 'Italian Game: 3...Bc5', myResult: 'win' }),
      makeGame({ ecoCode: 'C50', ecoName: 'Italian Game: 3...Nf6', myResult: 'loss' }),
    ]

    const [family] = buildOpeningFamilies(games)
    expect(family.lines).toHaveLength(2)
    expect(family.lines.map((l) => l.ecoName).sort()).toEqual([
      'Italian Game: 3...Bc5',
      'Italian Game: 3...Nf6',
    ])
  })

  it('gives each line its own per-color scores and accuracy', () => {
    const bc5 = { ecoCode: 'C50', ecoName: 'Italian Game: 3...Bc5' }
    const nf6 = { ecoCode: 'C50', ecoName: 'Italian Game: 3...Nf6' }
    const analyzed = makeGame({ ...bc5, myColor: 'black', myResult: 'draw' })
    const games = [makeGame({ ...bc5, myColor: 'white' }), analyzed, makeGame(nf6)]
    const [family] = buildOpeningFamilies(games, {
      [analyzed.id]: { accuracy: 80, mistakes: 0, blunders: 0 },
    })
    const line = family.lines.find((l) => l.ecoName === bc5.ecoName)!
    expect(line.whiteGames).toBe(1)
    expect(line.whiteScore).toBe(1)
    expect(line.blackGames).toBe(1)
    expect(line.blackScore).toBe(0.5)
    expect(line.avgAccuracy).toBe(80)
    expect(family.lines.find((l) => l.ecoName === nf6.ecoName)!.avgAccuracy).toBeNull()
  })

  it('tells apart families sharing a label by the moves most of their games open with', () => {
    const label = 'Kings Pawn Opening Kings Knight Variation'
    const games = [
      makeGame({ ecoCode: 'C40', ecoName: label, movesSan: ['e4', 'e5', 'Nf3', 'd6', 'Bc4'] }),
      makeGame({ ecoCode: 'C40', ecoName: label, movesSan: ['e4', 'e5', 'Nf3', 'f5'] }),
      ...[
        ['e4', 'e5', 'Nf3', 'Nc6'],
        ['e4', 'e5', 'Nf3', 'Nc6', 'd4'],
        // A transposition, with the same code.
        ['e4', 'Nc6', 'Nf3', 'e5'],
      ].map((movesSan) => makeGame({ ecoCode: 'C44', ecoName: `${label}: 2...Nc6`, movesSan })),
      makeGame({ ecoCode: 'C50', movesSan: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] }),
    ]
    const byCode = new Map(buildOpeningFamilies(games).map((f) => [f.ecoCode, f]))
    expect(byCode.get('C40')!.firstMoves).toEqual(['e4', 'e5', 'Nf3'])
    expect(byCode.get('C44')!.firstMoves).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(byCode.get('C50')!.firstMoves).toBeNull()
  })

  it('buckets games with no ECO code under a null-coded "Unknown" family', () => {
    const games = [makeGame({ ecoCode: null, ecoName: null })]
    const [family] = buildOpeningFamilies(games)
    expect(family.ecoCode).toBeNull()
    expect(family.label).toBe('Unknown opening')
  })

  it('sorts families by game count, descending', () => {
    const games = [
      makeGame({ ecoCode: 'B20' }),
      makeGame({ ecoCode: 'C50' }),
      makeGame({ ecoCode: 'C50' }),
    ]
    const families = buildOpeningFamilies(games)
    expect(families.map((f) => f.ecoCode)).toEqual(['C50', 'B20'])
  })
})
