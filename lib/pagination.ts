/** The page numbers a pager shows: the first, the last, and `radius` either side of `page`, with
 *  `'gap'` where numbers are skipped. A gap of one page shows that page instead. */
export function pageWindow(page: number, totalPages: number, radius = 1): (number | 'gap')[] {
  const shown = new Set([1, totalPages])
  for (let p = page - radius; p <= page + radius; p++) {
    if (p >= 1 && p <= totalPages) shown.add(p)
  }
  const result: (number | 'gap')[] = []
  let prev = 0
  for (const p of [...shown].sort((a, b) => a - b)) {
    if (p - prev === 2) result.push(p - 1)
    else if (prev > 0 && p - prev > 2) result.push('gap')
    result.push(p)
    prev = p
  }
  return result
}

/** A `?page=` value as a page number from 1: a fraction would reach SQL's OFFSET, which rejects it. */
export function parsePageParam(value: string | undefined): number {
  const page = Math.floor(Number(value))
  return Number.isFinite(page) && page >= 1 ? page : 1
}
