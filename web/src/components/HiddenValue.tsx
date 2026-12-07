import type { ReactNode } from 'react'

/**
 * A value only a loan's two parties can read, as everyone else sees it (spec 5.1): drawn blurred,
 * hidden from assistive tech, and announced as "hidden". The visible label beside it says what it
 * is.
 */
export default function HiddenValue({ children }: { children: ReactNode }) {
  return (
    <>
      <span aria-hidden='true' className='blur-[6px] select-none'>
        {children}
      </span>
      <span className='sr-only'>hidden</span>
    </>
  )
}
