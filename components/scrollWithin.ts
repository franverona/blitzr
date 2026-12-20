/**
 * Scrolls `container` so `el` is in view, like `scrollIntoView({ block: 'nearest' })` but without
 * scrolling the page: on a phone that call would scroll `<main>` and push the board off screen.
 * `center` centers `el` instead of moving it only as far as the nearest edge.
 */
export function scrollWithin(
  container: HTMLElement,
  el: HTMLElement,
  axis: 'x' | 'y' = 'y',
  center = false,
) {
  const box = container.getBoundingClientRect()
  const target = el.getBoundingClientRect()
  const [start, end, viewStart, viewEnd] =
    axis === 'y'
      ? [target.top, target.bottom, box.top, box.bottom]
      : [target.left, target.right, box.left, box.right]
  let delta = 0
  if (center) delta = (start + end) / 2 - (viewStart + viewEnd) / 2
  else if (start < viewStart) delta = start - viewStart
  else if (end > viewEnd) delta = end - viewEnd
  if (delta === 0) return
  if (axis === 'y') container.scrollTop += delta
  else container.scrollLeft += delta
}
