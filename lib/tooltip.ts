/** Distance kept from the screen's edges. */
const MARGIN = 8

/** Where a tooltip goes, in viewport pixels: centered above its anchor, below when there's no room
 *  above, and always inside the screen. */
export function placeTooltip(
  anchor: { left: number; top: number; right: number; bottom: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const clamp = (value: number, length: number, available: number) =>
    Math.max(MARGIN, Math.min(value, available - MARGIN - length))

  const above = anchor.top - size.height
  return {
    left: clamp((anchor.left + anchor.right - size.width) / 2, size.width, viewport.width),
    top: clamp(above >= MARGIN ? above : anchor.bottom, size.height, viewport.height),
  }
}
