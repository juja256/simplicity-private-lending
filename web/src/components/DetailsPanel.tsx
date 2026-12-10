import type { ReactNode } from 'react'

import CopyButton, { INHERIT_COLOUR } from '@/components/CopyButton'
import UnitText from '@/components/UnitText'

export interface DetailRow {
  label: string
  value: ReactNode
  /**
   * What the row's copy button copies: an identifier, such as a txid. The value is then set in the
   * monospace face, and its button tinted, as a lending key's are (`LendingKey`), so both read alike.
   */
  copyValue?: string
  /** Under the row, such as what the figure is made of. */
  note?: string
}

/**
 * A transaction's details, a label and its figure per row, as Review's rows show them: the label
 * muted, the figure in semibold tabular figures, in a quiet well. The label comes first and the
 * value right after it, so the row reads as one. A figure in a value or a note stays on one line
 * with its unit, also in a value that is a sentence.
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
            {row.copyValue ? (
              <>
                <span className='font-mono whitespace-nowrap'>{row.value}</span>
                <CopyButton value={row.copyValue} className={INHERIT_COLOUR} />
              </>
            ) : (
              <UnitText>{row.value}</UnitText>
            )}
          </dd>
          {row.note && (
            <dd className='text-note text-muted basis-full'>
              <UnitText>{row.note}</UnitText>
            </dd>
          )}
        </div>
      ))}
    </dl>
  )
}
