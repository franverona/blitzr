'use client'

import { useEffect, useState, useTransition } from 'react'
import { exportRepertoirePgn } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import type { RepertoireColor } from '@/lib/types'
import { ErrorText } from './ErrorText'
import { buttonClass } from './styles'

const COPIED_FEEDBACK_MS = 1500
const BUTTON_CLASS = buttonClass({ size: 'xs' })

/** Download or copy the color's tree as a PGN with variations, built server-side from the DB. */
export function RepertoireExport({ color }: { color: RepertoireColor }) {
  const s = getStrings()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS)
    return () => clearTimeout(timeout)
  }, [copied])

  function run(deliver: (pgn: string) => Promise<void> | void) {
    setError(null)
    startTransition(async () => {
      try {
        const result = await exportRepertoirePgn(color)
        if (!result.ok) setError(result.error)
        else await deliver(result.pgn)
      } catch (err) {
        console.error(err)
        setError(s.repertoire.exportFailed)
      }
    })
  }

  function download(pgn: string) {
    const url = URL.createObjectURL(new Blob([pgn], { type: 'application/x-chess-pgn' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `blitzr-repertoire-${color}-${new Date().toISOString().slice(0, 10)}.pgn`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function copy(pgn: string) {
    await navigator.clipboard.writeText(pgn)
    setCopied(true)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-2" title={s.repertoire.exportPgnTitle}>
        <button onClick={() => run(download)} disabled={isPending} className={BUTTON_CLASS}>
          {s.repertoire.exportPgn}
        </button>
        <button onClick={() => run(copy)} disabled={isPending} className={BUTTON_CLASS}>
          {copied ? s.repertoire.pgnCopied : s.repertoire.copyPgn}
        </button>
      </div>
      {error && <ErrorText className="text-xs">{error}</ErrorText>}
    </div>
  )
}
