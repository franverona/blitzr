import { describe, expect, it } from 'vitest'
import { tidyEcoName } from '@/lib/ecoName'

describe('tidyEcoName', () => {
  it('restores apostrophes and hyphens a Chess.com slug lost', () => {
    expect(tidyEcoName('Kings Pawn Opening Kings Knight Variation')).toBe(
      "King's Pawn Opening King's Knight Variation",
    )
    expect(tidyEcoName('Queens Pawn Opening: 1...d5')).toBe("Queen's Pawn Opening: 1...d5")
    expect(tidyEcoName('Van t Kruijs Opening: 1...e5')).toBe("Van't Kruijs Opening: 1...e5")
    expect(tidyEcoName('Petrovs Defense Three Knights Game')).toBe(
      "Petrov's Defense Three Knights Game",
    )
    expect(tidyEcoName('Caro Kann Defense: 2.d4')).toBe('Caro-Kann Defense: 2.d4')
  })

  it('moves the move list of a "with 1 e4" name out of the family name', () => {
    expect(tidyEcoName('Modern Defense with: 1 e4 2.d4 d6')).toBe('Modern Defense: 1.e4 2.d4 d6')
  })

  it("leaves Lichess's names and plural words alone", () => {
    for (const name of ["Queen's Gambit Declined", 'Four Knights Game', 'Caro-Kann Defense']) {
      expect(tidyEcoName(name)).toBe(name)
    }
  })
})
