import type { ReactNode } from 'react'

const TONE = {
  good: 'bg-private-tint text-private-text',
  neutral: 'bg-surface-quiet text-ink-body',
  warning: 'bg-warning-tint text-warning-text',
} as const

/** A short state, such as "Verified" or "Due in 2 days" (spec 5.2), with an optional icon. */
export default function StatusPill({
  tone,
  icon,
  children,
}: {
  tone: 'good' | 'neutral' | 'warning'
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <span
      className={`text-note inline-flex items-center gap-1.5 rounded-full px-3 py-[3px] font-medium whitespace-nowrap ${TONE[tone]}`}
    >
      {icon && (
        <span aria-hidden='true' className='inline-flex size-4 shrink-0 [&>svg]:size-4'>
          {icon}
        </span>
      )}
      {children}
    </span>
  )
}
