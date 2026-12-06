// Chess.com's ECO URL slugs lose apostrophes and hyphens ("Kings-Pawn", "Caro-Kann" -> "Caro Kann").
const POSSESSIVES = [
  'Alekhine',
  'Bird',
  'Bishop',
  'Grob',
  'King',
  'Larsen',
  'Owen',
  'Petrov',
  'Queen',
  'Santasiere',
]

const HYPHENATED = [
  'Blackmar Diemer',
  'Bogo Indian',
  'Busch Gass',
  'Caro Kann',
  'Colle Zukertort',
  'Hennig Schara',
  'Neo Grunfeld',
  'Nimzo Indian',
  'Nimzo Larsen',
  'Richter Rauzer',
  'Schliemann Jaenisch',
  'Semi Slav',
  'Semi Tarrasch',
  'Smith Morra',
  'Wilkes Barre',
]

const POSSESSIVE_RE = new RegExp(`\\b(${POSSESSIVES.join('|')})s\\b`, 'g')
const HYPHENATED_RE = new RegExp(`\\b(${HYPHENATED.join('|')})\\b`, 'g')

/** Restores the punctuation an opening name lost in a Chess.com slug. Leaves already-correct
 *  names (Lichess's) alone. */
export function tidyEcoName(name: string): string {
  return (
    name
      .replace(POSSESSIVE_RE, "$1's")
      .replace(HYPHENATED_RE, (m) => m.replace(' ', '-'))
      .replace(/\bVan t\b/g, "Van't")
      // "Modern-Defense-with-1-e4-2.d4" splits at the "1": "Modern Defense with: 1 e4 2.d4".
      .replace(/ with: (\d+) /, ': $1.')
  )
}
