import Link from 'next/link'
import { getStrings } from '@/lib/i18n/strings'
import { pageWindow } from '@/lib/pagination'
import { buttonClass } from './styles'

const ITEM_CLASS =
  'flex h-8 min-w-8 items-center justify-center tabular-nums pointer-coarse:h-11 pointer-coarse:min-w-10'

/** Previous/next and numbered page links, the first and last always among them. */
export function Pagination({
  page,
  totalPages,
  href,
  className = '',
}: {
  page: number
  totalPages: number
  href: (page: number) => string
  className?: string
}) {
  const s = getStrings().common.pagination
  if (totalPages <= 1) return null
  return (
    <nav aria-label={s.label} className={`flex flex-wrap items-center gap-1 ${className}`}>
      <StepLink page={page - 1} disabled={page <= 1} href={href} label={s.previous}>
        <Chevron d="M15 6l-6 6 6 6" />
      </StepLink>
      {pageWindow(page, totalPages).map((p, i) =>
        p === 'gap' ? (
          <span key={`gap-${i}`} aria-hidden className={`${ITEM_CLASS} text-zinc-500`}>
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-label={s.page(p)}
            aria-current={p === page ? 'page' : undefined}
            className={`${ITEM_CLASS} ${buttonClass({ variant: p === page ? 'primary' : 'secondary', size: 'sm' })}`}
          >
            {p}
          </Link>
        ),
      )}
      <StepLink page={page + 1} disabled={page >= totalPages} href={href} label={s.next}>
        <Chevron d="M9 6l6 6-6 6" />
      </StepLink>
    </nav>
  )
}

function StepLink({
  page,
  disabled,
  href,
  label,
  children,
}: {
  page: number
  disabled: boolean
  href: (page: number) => string
  label: string
  children: React.ReactNode
}) {
  const className = `${ITEM_CLASS} ${buttonClass({ size: 'sm' })}`
  if (disabled) {
    return (
      <span
        role="link"
        aria-disabled
        aria-label={label}
        className={`${className} pointer-events-none text-zinc-400 dark:text-zinc-600`}
      >
        {children}
      </span>
    )
  }
  return (
    <Link href={href(page)} aria-label={label} title={label} className={className}>
      {children}
    </Link>
  )
}

function Chevron({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  )
}
