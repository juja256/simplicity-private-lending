import type { ReactNode } from 'react'

import type { BorrowerStep } from './borrowerSteps'

interface BorrowerTitleProps {
  step: BorrowerStep
  /** The page's title, its `h1`. */
  children: ReactNode
  /** Beside the title, such as a privacy tag. */
  aside?: ReactNode
}

/**
 * A borrower page's title (spec 6.3): "Step n of 3" over the `h1` below 1024 px, where the top bar
 * shows no steps, and `aside` beside them.
 */
export default function BorrowerTitle({ step, children, aside }: BorrowerTitleProps) {
  return (
    <div className='flex flex-wrap items-end justify-between gap-x-6 gap-y-2'>
      <div className='flex min-w-0 flex-col gap-1.5'>
        <p className='text-muted text-sm font-semibold lg:hidden'>Step {step + 1} of 3</p>
        <h1 className='text-title-phone sm:text-title font-display font-bold'>{children}</h1>
      </div>
      {aside !== undefined && (
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>{aside}</div>
      )}
    </div>
  )
}
