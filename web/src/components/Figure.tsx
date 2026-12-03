import type { ReactNode } from 'react'

interface FigureProps {
  label: ReactNode
  value: ReactNode
  note?: ReactNode
  /** fact: a label above a 24 px value and a rule (Review); stat: a 30 px value above its label. */
  layout?: 'fact' | 'stat'
}

/** One figure with its label and an optional note (spec 5.2), as Review and the summaries show it. */
export default function Figure({ label, value, note, layout = 'fact' }: FigureProps) {
  if (layout === 'stat') {
    return (
      <div className='flex flex-col gap-1'>
        <span className='font-display text-figure font-semibold'>{value}</span>
        <span className='text-muted text-sm'>{label}</span>
        {note && <span className='text-note text-muted'>{note}</span>}
      </div>
    )
  }

  return (
    <div className='border-divider flex flex-col gap-1 border-b pb-3'>
      <span className='text-note text-muted'>{label}</span>
      <span className='font-display text-2xl font-semibold'>{value}</span>
      {note && <span className='text-note text-muted'>{note}</span>}
    </div>
  )
}
