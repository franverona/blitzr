import { describe, expect, it } from 'vitest'
import { pageWindow, parsePageParam } from '@/lib/pagination'

describe('pageWindow', () => {
  it('shows the first and last page around a window, with gaps', () => {
    expect(pageWindow(50, 247)).toEqual([1, 'gap', 49, 50, 51, 'gap', 247])
  })

  it('fills a one-page gap instead of showing an ellipsis', () => {
    expect(pageWindow(4, 10)).toEqual([1, 2, 3, 4, 5, 'gap', 10])
  })

  it('handles the ends and short page counts', () => {
    expect(pageWindow(1, 247)).toEqual([1, 2, 'gap', 247])
    expect(pageWindow(247, 247)).toEqual([1, 'gap', 246, 247])
    expect(pageWindow(2, 3)).toEqual([1, 2, 3])
    expect(pageWindow(1, 1)).toEqual([1])
  })
})

describe('parsePageParam', () => {
  it('reads whole pages from 1, flooring fractions and ignoring anything else', () => {
    expect(parsePageParam('3')).toBe(3)
    expect(parsePageParam('1.01')).toBe(1)
    expect(parsePageParam('2.9')).toBe(2)
    for (const bad of [undefined, '', 'x', '0', '-2', '0.5', '1e999', '-Infinity']) {
      expect(parsePageParam(bad)).toBe(1)
    }
  })
})
