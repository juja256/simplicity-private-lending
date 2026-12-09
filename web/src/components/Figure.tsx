import type { ReactNode } from 'react'

import UnitText from '@/components/UnitText'

interface FigureProps {
  label: ReactNode
  value: ReactNode
  /** The value's tooltip, such as why it is an upper bound. */
  title?: string
  note?: ReactNode
  /** fact: a label above a 24 px value and a rule (Review); stat: a 30 px value above its label. */
  layout?: 'fact' | 'stat'
}

/**
 * One figure with its label and an optional note (spec 5.2), as Review and the summaries show it.
 * A unit in the value stays whole, while the figure may sit above it in a narrow column; one in
 * the note stays with its figure.
 */
export default function Figure({ label, value, title, note, layout = 'fact' }: FigureProps) {
  const shown = <UnitText keep='unit'>{value}</UnitText>
  const noted = note && (
    <span className='text-note text-muted'>
      <UnitText>{note}</UnitText>
    </span>
  )
  if (layout === 'stat') {
    return (
      <div className='flex flex-col gap-1'>
        <span className='font-display text-figure font-semibold' title={title}>
          {shown}
        </span>
        <span className='text-muted text-sm'>{label}</span>
        {noted}
      </div>
    )
  }

  return (
    <div className='border-divider flex flex-col gap-1 border-b pb-3'>
      <span className='text-note text-muted'>{label}</span>
      <span className='font-display text-2xl font-semibold' title={title}>
        {shown}
      </span>
      {noted}
    </div>
  )
}
