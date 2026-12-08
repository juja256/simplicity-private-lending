import { Fragment } from 'react'

import HiddenValue from '@/components/HiddenValue'
import PrivacyTag from '@/components/PrivacyTag'

import { EXAMPLE_LOAN } from '../landingContent'

/**
 * One view of the example loan: its title and tag, then the same rows in both views, blurred for
 * everyone else and clear for its two parties. The status is on the chain, so both read it.
 */
function LoanView({
  title,
  kind,
  className,
}: {
  title: string
  kind: 'private' | 'public'
  className: string
}) {
  return (
    <section className={`flex flex-col gap-6 rounded-3xl p-7 ${className}`}>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h2 className='font-display text-section font-semibold'>{title}</h2>
        <PrivacyTag kind={kind} />
      </div>
      <dl className='grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-6 gap-y-3'>
        {EXAMPLE_LOAN.rows.map(({ label, value }) => (
          <Fragment key={label}>
            <dt className='text-muted'>{label}</dt>
            <dd className='text-right text-xl font-semibold tabular-nums'>
              {kind === 'public' ? <HiddenValue>{value}</HiddenValue> : value}
            </dd>
          </Fragment>
        ))}
        <dt className='text-muted'>Status</dt>
        <dd className='text-right text-xl font-semibold tabular-nums'>{EXAMPLE_LOAN.status}</dd>
      </dl>
    </section>
  )
}

/**
 * The hero's two views of one loan (6.1): what everyone else sees, on glass over the loan's large
 * figures (5.1: the one place glass is used), and what the borrower and the lender see.
 *
 * The figures sit only behind the glass: its box, the card's own size and corners, clips them, so
 * at every width the frosting covers every part of them that shows, and they may be cropped.
 * `isolate` keeps them behind the card and above the page. They are decoration; the rows say the
 * same.
 */
export function LoanViews() {
  return (
    <div className='grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] gap-5'>
      <div className='relative isolate grid overflow-hidden rounded-3xl'>
        <div
          aria-hidden='true'
          className='font-display text-hero-figure pointer-events-none absolute inset-0 -z-10 flex flex-col items-center justify-center text-[88px] leading-[0.95] font-bold tracking-[-0.04em] whitespace-nowrap select-none sm:text-[168px]'
        >
          {EXAMPLE_LOAN.figures.map(figure => (
            <span key={figure}>{figure}</span>
          ))}
        </div>
        <LoanView
          title='What everyone else sees'
          kind='public'
          className='glass border-glass-line border'
        />
      </div>
      <LoanView
        title={`What you and ${EXAMPLE_LOAN.lender} see`}
        kind='private'
        className='bg-surface'
      />
    </div>
  )
}
