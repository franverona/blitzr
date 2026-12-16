import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { repertoireLines } from '@/lib/repertoire'
import { repertoirePgn } from '@/lib/repertoirePgn'
import type { RepertoireColor, RepertoireNode } from '@/lib/types'

const OPTIONS = { event: 'Repertoire: White', date: new Date(2026, 11, 16) }

let clock = 0
/** Nodes for SAN lines from the start, sharing prefixes, created in the order given. */
function tree(color: RepertoireColor, lines: string[][]): RepertoireNode[] {
  const nodes: RepertoireNode[] = []
  for (const line of lines) {
    const chess = new Chess()
    let parentId: string | null = null
    line.forEach((san, i) => {
      chess.move(san)
      const existing = nodes.find((n) => n.parentId === parentId && n.moveSan === san)
      if (existing) {
        parentId = existing.id
        return
      }
      const node: RepertoireNode = {
        id: `${color}-${nodes.length}`,
        color,
        parentId,
        ply: i + 1,
        moveSan: san,
        fen: chess.fen(),
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)).toISOString(),
      }
      nodes.push(node)
      parentId = node.id
    })
  }
  return nodes
}

function movetext(pgn: string): string {
  return pgn.split('\n\n')[1].replace(/\n/g, ' ').trim()
}

/** Every root-to-leaf line in the PGN's movetext, read back through its variations. */
function readLines(pgn: string): string[][] {
  const tokens = movetext(pgn)
    .replace(/\(/g, ' ( ')
    .replace(/\)/g, ' ) ')
    .split(/\s+/)
    .filter((t) => t && !/^\d+\.(\.\.)?$/.test(t) && t !== '*')
  const leaves: string[][] = []
  const stack: string[][] = []
  let line: string[] = []
  let extended = false
  for (const token of tokens) {
    if (token === '(') {
      stack.push(line)
      line = line.slice(0, -1)
    } else if (token === ')') {
      leaves.push(line)
      line = stack.pop()!
    } else {
      line = [...line, token]
      extended = true
    }
  }
  if (extended) leaves.push(line)
  return leaves
}

const sorted = (lines: string[][]) => lines.map((l) => l.join(' ')).sort()

describe('repertoirePgn', () => {
  it('returns null for an empty repertoire', () => {
    expect(repertoirePgn([], 'white', OPTIONS)).toBeNull()
  })

  it('writes the seven tag roster plus the orientation', () => {
    const pgn = repertoirePgn(tree('black', [['e4', 'c5']]), 'black', {
      event: 'Repertorio: "negras"',
      date: new Date(2026, 0, 5),
    })!
    expect(pgn).toBe(
      [
        '[Event "Repertorio: \\"negras\\""]',
        '[Site "Blitzr"]',
        '[Date "2026.01.05"]',
        '[Round "-"]',
        '[White "?"]',
        '[Black "?"]',
        '[Result "*"]',
        '[Orientation "black"]',
        '',
        '1. e4 c5 *',
        '',
      ].join('\n'),
    )
  })

  it('keeps the earliest move as the main line and numbers moves after a variation', () => {
    const nodes = tree('white', [
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
      ['e4', 'c5', 'Nf3', 'd6'],
      ['e4', 'e5', 'Nf3', 'd6', 'd4'],
      ['d4'],
    ])
    const pgn = repertoirePgn(nodes, 'white', OPTIONS)!
    expect(movetext(pgn)).toBe(
      '1. e4 (1. d4) 1... e5 (1... c5 2. Nf3 d6) 2. Nf3 Nc6 (2... d6 3. d4) 3. Bb5 *',
    )
  })

  it('round-trips every line of the tree, and chess.js loads the main line', () => {
    const lines = [
      ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5'],
      ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3'],
      ['d4', 'd5', 'c4', 'dxc4', 'e3'],
      ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2'],
      ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4'],
      ['d4', 'f5', 'g3'],
    ]
    const nodes = tree('white', lines)
    const pgn = repertoirePgn(nodes, 'white', OPTIONS)!
    expect(sorted(readLines(pgn))).toEqual(sorted(repertoireLines(nodes, 'white')))
    expect(pgn.split('\n').every((line) => line.length <= 80)).toBe(true)

    const chess = new Chess()
    chess.loadPgn(pgn)
    expect(chess.history()).toEqual(lines[0])
  })

  it('writes a transposition once per branch that reaches it', () => {
    // 1. d4 Nf6 2. c4 e6 and 1. c4 e6 2. d4 Nf6 reach the same position.
    const nodes = tree('white', [
      ['d4', 'Nf6', 'c4', 'e6', 'Nc3'],
      ['c4', 'e6', 'd4', 'Nf6', 'Nc3'],
    ])
    const pgn = repertoirePgn(nodes, 'white', OPTIONS)!
    expect(movetext(pgn)).toBe('1. d4 (1. c4 e6 2. d4 Nf6 3. Nc3) 1... Nf6 2. c4 e6 3. Nc3 *')
  })

  it('leaves out other colors, orphans and moves that no longer replay', () => {
    const white = tree('white', [['e4', 'e5']])
    const black = tree('black', [['d4', 'd5']])
    const base = white[1]
    const nodes: RepertoireNode[] = [
      ...white,
      ...black,
      { ...base, id: 'orphan', parentId: 'missing', moveSan: 'Nf3' },
      { ...base, id: 'illegal', parentId: base.id, moveSan: 'Ke3', createdAt: '2025-01-01' },
      { ...base, id: 'below-illegal', parentId: 'illegal', moveSan: 'Nc6' },
    ]
    const pgn = repertoirePgn(nodes, 'white', OPTIONS)!
    expect(movetext(pgn)).toBe('1. e4 e5 *')
  })

  it('normalizes SAN to what chess.js writes', () => {
    const [node] = tree('white', [['e4']])
    const pgn = repertoirePgn([{ ...node, moveSan: 'e2e4' }], 'white', OPTIONS)!
    expect(movetext(pgn)).toBe('1. e4 *')
  })
})
