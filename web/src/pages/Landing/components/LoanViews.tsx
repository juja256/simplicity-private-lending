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
 */
export function LoanViews() {
  return (
    <div className='grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] gap-5'>
      <LoanView
        title='What everyone else sees'
        kind='public'
        className='glass border-glass-line border'
      />
      <LoanView
        title={`What you and ${EXAMPLE_LOAN.lender} see`}
        kind='private'
        className='bg-surface'
      />
    </div>
  )
}
