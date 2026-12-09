import type { ReactNode } from 'react'

import LendingKey from '@/components/LendingKey'
import UnitText from '@/components/UnitText'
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
  /**
   * When the terms were published, such as "3 hours ago": muted beside the name, with the key
   * under them. Without it the key sits beside the name.
   */
  published?: string
  /** quiet (default) on a white panel, as in Profile; surface on the page's ground, as listed. */
  fill?: 'quiet' | 'surface'
  /** The name's heading level in the page; 3 by default. */
  headingLevel?: 2 | 3
}

const FILL = { quiet: 'bg-surface-quiet', surface: 'bg-surface' } as const

/**
 * A lender as the borrower app shows it (spec 6.2 and 6.3): its directory name, its key in the
 * short form and, in the directory, when its terms were published, then its four terms for the
 * pair, with an optional action under them. The name is the owner's choice, so it sits in `<bdi>`
 * beside the key. The short key has no copy button: a borrower checks the key its lender gave it,
 * never a key copied from the directory.
 */
export default function LenderCard({
  name,
  keyText,
  terms,
  pair,
  action,
  published,
  fill = 'quiet',
  headingLevel = 3,
}: LenderCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const key = (
    <span className='text-muted text-xs'>
      <LendingKey keyText={keyText} copy='none' />
    </span>
  )

  return (
    <article className={`${FILL[fill]} flex flex-col gap-2.5 rounded-[1.25rem] p-[18px]`}>
      <div className='flex flex-col gap-0.5'>
        <div className='flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5'>
          <Heading className='font-display min-w-0 text-xl font-bold [overflow-wrap:anywhere]'>
            <bdi>{name}</bdi>
          </Heading>
          {published === undefined ? (
            key
          ) : (
            <span className='text-muted text-xs'>
              <span className='sr-only'>Terms published </span>
              {published}
            </span>
          )}
        </div>
        {published !== undefined && key}
      </div>
      <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm tabular-nums'>
        {pairTermRows(terms, pair.principal, pair.collateral).map(({ label, value }) => (
          <div key={label} className='contents'>
            <dt className='text-muted'>
              <UnitText>{label}</UnitText>
            </dt>
            <dd className='text-right font-semibold'>
              <UnitText>{value}</UnitText>
            </dd>
          </div>
        ))}
      </dl>
      {action}
    </article>
  )
}
