import { Fragment, type ReactNode } from 'react'

import { unitRuns } from '@/utils/unitRuns'

interface UnitTextProps {
  /** Text gets its units kept whole; any other node is shown as it is. */
  children: ReactNode
  /**
   * amount (the default): each figure stays on one line with its unit, for rows, cards and notes.
   * unit: only the unit stays whole and the figure may sit on the line above it, for a large
   * figure in a narrow column, which a figure and its unit together would overflow.
   */
  keep?: 'amount' | 'unit'
}

/**
 * Text with no unit broken across lines (battle-test F12): "tL-BTC" would otherwise break at its
 * hyphen. The text itself is unchanged, plain spaces and all, as it is copied; one span holds it,
 * so a flex row takes it as one item.
 */
export default function UnitText({ children, keep = 'amount' }: UnitTextProps) {
  if (typeof children !== 'string') return children
  return (
    <span>
      {unitRuns(children).map((run, index) =>
        run.kind === 'text' ? (
          <Fragment key={index}>{run.text}</Fragment>
        ) : keep === 'amount' ? (
          <span key={index} className='whitespace-nowrap'>
            {run.figure}
            {run.unit}
          </span>
        ) : (
          <Fragment key={index}>
            {run.figure}
            <span className='whitespace-nowrap'>{run.unit}</span>
          </Fragment>
        ),
      )}
    </span>
  )
}
