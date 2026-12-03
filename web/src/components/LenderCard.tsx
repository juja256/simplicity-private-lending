import type { ReactNode } from 'react'

import LendingKey from '@/components/LendingKey'
import { pairTermRows, type PairTermsInput, type TermsPair } from '@/privateLending/lenderTerms'

interface LenderCardProps {
  /** The name the lender's key signed in its verified entry: its owner chose it. */
  name: string
  /** The lender's key, as `lk1` text. */
  keyText: string
  /** The verified terms for `pair`. */
  terms: PairTermsInput
  pair: TermsPair
  /** Under the terms, such as Choose a lender's "Borrow from <name>". */
  action?: ReactNode
  /** The name's heading level in the page; 3 by default. */
  headingLevel?: 2 | 3
}

/**
 * A lender as the borrower app shows it (spec 6.2 and 6.3): its directory name, its key in the
 * short form, and its four terms for the pair, with an optional action under them. The name is
 * the owner's choice, so it sits in `<bdi>` beside the key. The short key has no copy button: a
 * borrower checks the key its lender gave it, never a key copied from the directory.
 */
export default function LenderCard({
  name,
  keyText,
  terms,
  pair,
  action,
  headingLevel = 3,
}: LenderCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'

  return (
    <article className='bg-surface-quiet flex flex-col gap-2.5 rounded-[1.25rem] p-[18px]'>
      <div className='flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5'>
        <Heading className='font-display min-w-0 text-xl font-bold [overflow-wrap:anywhere]'>
          <bdi>{name}</bdi>
        </Heading>
        <span className='text-muted text-xs'>
          <LendingKey keyText={keyText} copy='none' />
        </span>
      </div>
      <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm tabular-nums'>
        {pairTermRows(terms, pair.principal, pair.collateral).map(({ label, value }) => (
          <div key={label} className='contents'>
            <dt className='text-muted'>{label}</dt>
            <dd className='text-right font-semibold'>{value}</dd>
          </div>
        ))}
      </dl>
      {action}
    </article>
  )
}
