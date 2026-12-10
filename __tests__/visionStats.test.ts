import { describe, expect, it } from 'vitest'
import type { VisionRun } from '@/lib/types'
import { buildVisionStats } from '@/lib/visionStats'

let nextId = 1
function run(partial: Partial<VisionRun>): VisionRun {
  const id = nextId++
  return {
    id,
    mode: 'squares',
    side: 'white',
    timeMode: 'time',
    score: 0,
    mistakes: 0,
    durationMs: 30000,
    createdAt: new Date(Date.UTC(2026, 0, id)).toISOString(),
    ...partial,
  }
}

describe('buildVisionStats', () => {
  it('lists every mode × time mode, empty ones included', () => {
    const stats = buildVisionStats([])
    expect(stats).toHaveLength(8)
    expect(stats[0]).toMatchObject({ mode: 'squares', timeMode: 'time', runs: 0, best: null })
  })

  it('groups by mode and time mode, whatever the side', () => {
    const stats = buildVisionStats([
      run({ score: 10 }),
      run({ score: 14, side: 'black' }),
      run({ score: 12 }),
      run({ score: 30, timeMode: 'streak' }),
    ])
    const time = stats.find((c) => c.mode === 'squares' && c.timeMode === 'time')
    expect(time).toMatchObject({ runs: 3, best: 14, last: 12, recentAverage: 12 })
    expect(time?.series.map((p) => p.score)).toEqual([10, 14, 12])
    expect(stats.find((c) => c.mode === 'squares' && c.timeMode === 'streak')?.best).toBe(30)
  })

  it('averages only the last ten runs', () => {
    const runs = [run({ score: 100 }), ...Array.from({ length: 10 }, () => run({ score: 5 }))]
    expect(buildVisionStats(runs)[0].recentAverage).toBe(5)
  })
})
