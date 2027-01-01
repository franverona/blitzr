'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { placeTooltip } from '@/lib/tooltip'

let closeCurrent: (() => void) | null = null

/** A term explained on hover, keyboard focus or tap. It's a `<button>`, so inside a link, button or
 *  label keep `<abbr title>` or move the term out. `className` replaces the dotted underline. */
export function Tooltip({
  text,
  className = 'underline decoration-dotted underline-offset-2',
  children,
}: {
  text: string
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const tipRef = useRef<HTMLSpanElement>(null)
  const id = useId()

  useEffect(() => {
    const trigger = triggerRef.current
    const tip = tipRef.current
    if (!open || !trigger || !tip) return
    const close = () => setOpen(false)
    closeCurrent?.()
    closeCurrent = close

    const place = () => {
      const { clientWidth, clientHeight } = document.documentElement
      const { left, top } = placeTooltip(
        trigger.getBoundingClientRect(),
        { width: tip.offsetWidth, height: tip.offsetHeight },
        { width: clientWidth, height: clientHeight },
      )
      tip.style.left = `${left}px`
      tip.style.top = `${top}px`
    }
    tip.showPopover()
    place()

    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (!wrapperRef.current?.contains(e.target as Node)) close()
      },
      options,
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape') return
        // Only the tooltip: not the dialog around it, nor the board's explore mode.
        e.preventDefault()
        e.stopPropagation()
        close()
      },
      options,
    )
    window.addEventListener(
      'scroll',
      (e) => {
        if (!(e.target as Node).contains(trigger)) return
        // Tabbing to the trigger scrolls it into view just after it opened.
        if (trigger.matches(':focus-visible')) place()
        else close()
      },
      options,
    )
    window.addEventListener('resize', close, options)
    return () => {
      controller.abort()
      if (closeCurrent === close) closeCurrent = null
      tip.hidePopover()
    }
  }, [open])

  return (
    <span
      ref={wrapperRef}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setOpen(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setOpen(false)
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-describedby={id}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) setOpen(true)
        }}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          // A mouse already opened it by hovering.
          const mouse = (e.nativeEvent as PointerEvent).pointerType === 'mouse'
          setOpen((o) => mouse || !o)
        }}
        className={`relative cursor-help [text-align:inherit] [text-transform:inherit] pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-2 ${className}`}
      >
        {children}
      </button>
      {/* `manual`: iOS before 18.3 doesn't close an `auto` one on an outside tap. The padding
          bridges the gap to the trigger, so the mouse can move onto the text. */}
      <span
        ref={tipRef}
        id={id}
        role="tooltip"
        popover="manual"
        className="inset-auto m-0 w-max max-w-[min(20rem,calc(100vw-1rem))] cursor-auto border-0 bg-transparent p-0 py-1.5 text-left text-sm font-normal tracking-normal whitespace-normal normal-case"
      >
        <span className="block rounded-md border border-zinc-300 bg-white px-3 py-2 text-zinc-800 shadow-lg dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100">
          {text}
        </span>
      </span>
    </span>
  )
}
