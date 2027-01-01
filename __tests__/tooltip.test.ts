import { describe, expect, it } from 'vitest'
import { placeTooltip } from '@/lib/tooltip'

const phone = { width: 360, height: 640 }
const size = { width: 200, height: 60 }
const anchorAt = (left: number, top: number) => ({ left, top, right: left + 40, bottom: top + 20 })

describe('placeTooltip', () => {
  it('centers above the anchor', () => {
    expect(placeTooltip(anchorAt(160, 300), size, phone)).toEqual({ left: 80, top: 240 })
  })

  it('goes below when there is no room above', () => {
    expect(placeTooltip(anchorAt(160, 50), size, phone)).toEqual({ left: 80, top: 70 })
  })

  it('stays inside the left and right edges', () => {
    expect(placeTooltip(anchorAt(0, 300), size, phone).left).toBe(8)
    expect(placeTooltip(anchorAt(320, 300), size, phone).left).toBe(152)
  })

  it('stays inside the bottom edge when it fits on neither side', () => {
    const tall = { width: 200, height: 400 }
    expect(placeTooltip(anchorAt(160, 300), tall, phone).top).toBe(232)
  })
})
