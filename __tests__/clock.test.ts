import { describe, expect, it } from 'vitest'
import {
  clockAtPly,
  clockIncrementSeconds,
  clockShareBeforePly,
  formatClock,
  formatTimeControl,
  initialClockSeconds,
  plyClocks,
  thinkSecondsForPly,
  timeTroublePlies,
} from '@/lib/clock'

describe('initialClockSeconds', () => {
  it('reads the base time and skips daily or unknown controls', () => {
    expect(initialClockSeconds('600')).toBe(600)
    expect(initialClockSeconds('180+2')).toBe(180)
    expect(initialClockSeconds('-')).toBeNull()
    expect(initialClockSeconds('1/86400')).toBeNull()
    expect(initialClockSeconds('')).toBeNull()
  })
})

describe('formatTimeControl', () => {
  const days = (n: number) => `${n}d`
  it('shows minutes+increment, days for daily, and nothing when unknown', () => {
    expect(formatTimeControl('180+2', days)).toBe('3+2')
    expect(formatTimeControl('600', days)).toBe('10+0')
    expect(formatTimeControl('15+0', days)).toBe('¼+0')
    expect(formatTimeControl('90+1', days)).toBe('1.5+1')
    expect(formatTimeControl('1/86400', days)).toBe('1d')
    expect(formatTimeControl('1/259200', days)).toBe('3d')
    expect(formatTimeControl('-', days)).toBeNull()
    expect(formatTimeControl('', days)).toBeNull()
  })
})

describe('plyClocks', () => {
  it("reads each ply's clock, or nothing when a ply lacks one", () => {
    const pgn = '1. e4 {[%clk 0:09:57.1]} 1... d5 { [%clk 0:10:00] } 2. exd5 {[%clk 1:00:01]} *'
    expect(plyClocks(pgn, 3)).toEqual([597.1, 600, 3601])
    expect(plyClocks(pgn, 4)).toBeNull()
    expect(plyClocks('1. e4 d5 *', 2)).toBeNull()
  })
})

describe('clockShareBeforePly', () => {
  it("uses the mover's clock after their previous move, all of it before their first", () => {
    const clocks = [590, 600, 300, 450]
    expect(clockShareBeforePly(clocks, 1, 600)).toBe(1)
    expect(clockShareBeforePly(clocks, 2, 600)).toBe(1)
    expect(clockShareBeforePly(clocks, 3, 600)).toBeCloseTo(590 / 600)
    expect(clockShareBeforePly(clocks, 5, 600)).toBe(0.5)
  })

  it("measures a berserker's share against their halved start", () => {
    // Black berserked a 3+0 game: 90 seconds, no increment.
    const clocks = [180, 90, 170, 60, 160, 40]
    expect(clockShareBeforePly(clocks, 4, 180)).toBe(1)
    expect(clockShareBeforePly(clocks, 6, 180)).toBeCloseTo(60 / 90)
    expect(clockShareBeforePly(clocks, 5, 180)).toBeCloseTo(170 / 180)
  })
})

describe('clockIncrementSeconds', () => {
  it('reads the increment, 0 without one', () => {
    expect(clockIncrementSeconds('180+2')).toBe(2)
    expect(clockIncrementSeconds('600')).toBe(0)
    expect(clockIncrementSeconds('-')).toBe(0)
  })
})

describe('thinkSecondsForPly', () => {
  it("takes the mover's clock before, minus after, plus the increment", () => {
    // 3+2: White's first move took 5s, Black's 3s, White's second 22s.
    const clocks = [177, 179, 157, 175]
    expect(thinkSecondsForPly(clocks, 1, 180, 2)).toBe(5)
    expect(thinkSecondsForPly(clocks, 2, 180, 2)).toBe(3)
    expect(thinkSecondsForPly(clocks, 3, 180, 2)).toBe(22)
    expect(thinkSecondsForPly(clocks, 4, 180, 2)).toBe(6)
  })

  it("counts a first move that left the clock untouched as instant, as Lichess's are", () => {
    const clocks = [300, 300, 302, 301]
    expect(thinkSecondsForPly(clocks, 1, 300, 3)).toBe(0)
    expect(thinkSecondsForPly(clocks, 2, 300, 3)).toBe(0)
    expect(thinkSecondsForPly(clocks, 3, 300, 3)).toBe(1)
  })

  it('starts a berserker on half the time, with no increment', () => {
    const clocks = [182, 90, 170, 80]
    expect(thinkSecondsForPly(clocks, 2, 180, 2)).toBe(0)
    expect(thinkSecondsForPly(clocks, 4, 180, 2)).toBe(10)
  })
})

describe('clockAtPly', () => {
  // White's clock after plies 1, 3; Black's after 2, 4.
  const clocks = [178, 179, 170, 160]

  it('shows the starting time before a side has moved', () => {
    expect(clockAtPly(clocks, 0, 180, 'white')).toBe(180)
    expect(clockAtPly(clocks, 0, 180, 'black')).toBe(180)
    expect(clockAtPly(clocks, 1, 180, 'black')).toBe(180)
  })

  it("shows each side's clock after their last move", () => {
    expect(clockAtPly(clocks, 1, 180, 'white')).toBe(178)
    expect(clockAtPly(clocks, 2, 180, 'white')).toBe(178)
    expect(clockAtPly(clocks, 2, 180, 'black')).toBe(179)
    expect(clockAtPly(clocks, 3, 180, 'white')).toBe(170)
    expect(clockAtPly(clocks, 4, 180, 'black')).toBe(160)
  })

  it('handles a position where Black moves first', () => {
    const fen = '8/8/8/8/8/8/k7/K7 b - - 0 1'
    expect(clockAtPly(clocks, 1, 180, 'black', fen)).toBe(178)
    expect(clockAtPly(clocks, 1, 180, 'white', fen)).toBe(180)
    expect(clockAtPly(clocks, 2, 180, 'white', fen)).toBe(179)
  })
})

describe('formatClock', () => {
  it('formats m:ss and h:mm:ss', () => {
    expect(formatClock(5)).toBe('0:05')
    expect(formatClock(185.7)).toBe('3:05')
    expect(formatClock(3725)).toBe('1:02:05')
  })
})

describe('timeTroublePlies', () => {
  it('marks moves made with under 10% and under 30 s left', () => {
    // 3+0: White drops to 15 s after ply 3, so ply 5 is in trouble; Black never is.
    expect(timeTroublePlies([170, 175, 15, 160, 10, 150], 180)).toEqual([5])
  })

  it('needs both: 10% of a long game is still plenty of time', () => {
    expect(timeTroublePlies([1700, 1700, 120, 1600, 100, 1500], 1800)).toEqual([])
  })
})
