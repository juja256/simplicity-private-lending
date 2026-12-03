import { Fragment, type ReactNode } from 'react'

import PrivacyTag from '@/components/PrivacyTag'

interface OutsiderRow {
  /** What the row is, visible to everyone: it is what a screen reader hears for a hidden value. */
  label: string
  value: ReactNode
  /** The chain does not show it: the value is drawn blurred and is hidden from assistive tech. */
  hidden: boolean
}

interface OutsiderViewProps {
  rows: OutsiderRow[]
  title?: string
}

/**
 * The "What everyone else sees" panel (spec 5.2): what the chain shows of a loan to anyone, with
 * the values only the two parties hold blurred. A blurred value is `aria-hidden` and announced as
 * "hidden" (spec 5.1: the visible label says what it is).
 */
export default function OutsiderView({
  rows,
  title = 'What everyone else sees',
}: OutsiderViewProps) {
  return (
    <section className='bg-surface-quiet flex flex-col gap-3 rounded-[18px] p-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h3 className='font-sans text-base font-semibold'>{title}</h3>
        <PrivacyTag kind='public' />
      </div>
      <dl className='grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm'>
        {rows.map(({ label, value, hidden }) => (
          <Fragment key={label}>
            <dt className='text-muted'>{label}</dt>
            <dd className='text-right font-semibold'>
              {hidden ? (
                <>
                  <span aria-hidden='true' className='blur-[6px] select-none'>
                    {value}
                  </span>
                  <span className='sr-only'>hidden</span>
                </>
              ) : (
                value
              )}
            </dd>
          </Fragment>
        ))}
      </dl>
    </section>
  )
}
