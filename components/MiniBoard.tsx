'use client'

import { Chessboard } from 'react-chessboard'
import { BoardCoordinates } from './BoardCoordinates'
import { useSettings } from './SettingsProvider'

/** Small non-interactive board for a single position. `coordinates` follows the setting. */
export function MiniBoard({
  fen,
  boardOrientation = 'white',
  coordinates = false,
}: {
  fen: string
  boardOrientation?: 'white' | 'black'
  coordinates?: boolean
}) {
  const boardColors = useSettings()
  return (
    <BoardCoordinates
      show={coordinates && boardColors.showCoordinates}
      orientation={boardOrientation}
    >
      {/* No pointer events: the board would block swipes, and cancel taps on a link around it. */}
      <div className="pointer-events-none aspect-square w-full overflow-hidden rounded">
        <Chessboard
          options={{
            position: fen,
            boardOrientation,
            allowDragging: false,
            showNotation: false,
            darkSquareStyle: { backgroundColor: boardColors.dark },
            lightSquareStyle: { backgroundColor: boardColors.light },
            pieces: boardColors.pieces,
          }}
        />
      </div>
    </BoardCoordinates>
  )
}
