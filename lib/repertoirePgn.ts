import { Chess } from 'chess.js'
import { buildRepertoireIndex } from './repertoire'
import type { RepertoireColor, RepertoireNode } from './types'

function escapeTag(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

/**
 * A color's repertoire tree as one PGN game: the earliest-added move at each position is the main
 * line, the others RAV variations. Each node is replayed from the start position, so a move that
 * doesn't replay (and everything below it) is left out. Null when there's nothing to export.
 * `Orientation` is the tag Lichess studies read to show the board from that side.
 */
export function repertoirePgn(
  nodes: RepertoireNode[],
  color: RepertoireColor,
  { event, date }: { event: string; date: Date },
): string | null {
  const index = buildRepertoireIndex(nodes.filter((n) => n.color === color))
  const ordered = (parentId: string | null) =>
    [...(index.get(parentId) ?? [])].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    )

  const chess = new Chess()
  // The legal children of the position on `chess`, with their SAN as chess.js writes it.
  const legal = (parentId: string | null) =>
    ordered(parentId).flatMap((node) => {
      try {
        const san = chess.move(node.moveSan).san
        chess.undo()
        return [{ node, san }]
      } catch {
        return []
      }
    })

  const tokens: string[] = []
  const moveToken = (ply: number, san: string, numbered: boolean) => {
    const number = Math.ceil(ply / 2)
    if (ply % 2 === 1) tokens.push(`${number}.`)
    else if (numbered) tokens.push(`${number}...`)
    tokens.push(san)
  }

  // Writes the line from the position on `chess` (`ply` moves in), leaving `chess` as it found it.
  const writeLine = (parentId: string | null, ply: number, numbered: boolean) => {
    const children = legal(parentId)
    if (children.length === 0) return
    const [main, ...alternatives] = children
    moveToken(ply + 1, main.san, numbered)
    for (const alt of alternatives) {
      tokens.push('(')
      moveToken(ply + 1, alt.san, true)
      chess.move(alt.san)
      writeLine(alt.node.id, ply + 1, false)
      chess.undo()
      tokens.push(')')
    }
    chess.move(main.san)
    writeLine(main.node.id, ply + 1, alternatives.length > 0)
    chess.undo()
  }
  writeLine(null, 0, true)
  if (tokens.length === 0) return null

  const pad = (n: number) => String(n).padStart(2, '0')
  const headers: [string, string][] = [
    ['Event', event],
    ['Site', 'Blitzr'],
    ['Date', `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`],
    ['Round', '-'],
    ['White', '?'],
    ['Black', '?'],
    ['Result', '*'],
    ['Orientation', color],
  ]
  const head = headers.map(([tag, value]) => `[${tag} "${escapeTag(value)}"]`).join('\n')
  const movetext = `${tokens.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')')} *`
  return `${head}\n\n${wrap(movetext, 80)}\n`
}

/** PGN's export format keeps movetext lines to 80 characters, breaking between tokens. */
function wrap(text: string, width: number): string {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) lines.push(line)
  return lines.join('\n')
}
