import { describe, expect, it } from 'vitest'
import { pageWindow } from '@/lib/pagination'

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
