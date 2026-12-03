import type { ReactNode } from 'react'

import CopyButton from '@/components/CopyButton'

export interface DetailRow {
  label: string
  value: ReactNode
  copyValue?: string
  /** Under the row, such as what the figure is made of. */
  note?: string
}

/**
 * A transaction's details, a label and its figure per row, as Review's rows show them: the label
 * muted, the figure in semibold tabular figures, in a quiet well. The label comes first and the
 * value right after it, so the row reads as one.
 */
export default function DetailsPanel({ rows }: { rows: DetailRow[] }) {
  return (
    <dl className='bg-surface-quiet flex flex-col gap-3 rounded-2xl px-4 py-3.5 tabular-nums'>
      {rows.map(row => (
        <div
          key={row.label}
          className='flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-0.5'
        >
          <dt className='text-muted'>{row.label}</dt>
          <dd className='text-foreground flex min-w-0 items-center gap-1 font-semibold'>
            {row.value}
            {row.copyValue && <CopyButton value={row.copyValue} />}
          </dd>
          {row.note && <dd className='text-note text-muted basis-full'>{row.note}</dd>}
        </div>
      ))}
    </dl>
  )
}
