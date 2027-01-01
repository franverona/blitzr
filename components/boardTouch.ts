import type { CSSProperties } from 'react'

// Both work through rules in globals.css that read these variables.

/** Options for every board with dragging. On touch screens only, they lift the dragged piece clear
 *  of the finger and mark its target square more clearly. */
export const DRAG_STYLES = {
  // On top of react-chessboard's own scale(1.2). Its `transform` can't do the lift: dnd-kit measures
  // that element and centers it back under the finger.
  draggingPieceStyle: { '--drag-lift': 'translateY(-70%) scale(1.67)' } as CSSProperties,
  dropSquareStyle: {
    boxShadow: 'var(--drop-square-shadow, inset 0 0 0 1px black)',
    zIndex: 'var(--drop-square-z, auto)',
  } as CSSProperties,
}

/** `boardStyle` for a board that never allows dragging: a swipe on a piece scrolls the page. */
export const STATIC_BOARD_STYLE = { '--piece-touch-action': 'auto' } as CSSProperties
