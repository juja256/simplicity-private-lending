import type { ReactNode } from 'react'

import PrivacyTag from '@/components/PrivacyTag'
import UnitText from '@/components/UnitText'
import type { PairAsset } from '@/constants/resolve-network-config'
import { describePairTerms, type PairTermsInput } from '@/privateLending/lenderTerms'

interface TermsBarProps {
  title: ReactNode
  pair: PairTermsInput
  principal: PairAsset
  collateral: PairAsset
  note?: ReactNode
}

/** A lender's published terms in one wrapping line, with the Public tag (spec 5.2). */
export default function TermsBar({ title, pair, principal, collateral, note }: TermsBarProps) {
  return (
    <div className='bg-surface-quiet flex flex-wrap items-center gap-x-[22px] gap-y-2.5 px-6 py-4 text-sm'>
      <PrivacyTag kind='public' />
      <span className='font-semibold'>{title}</span>
      {describePairTerms(pair, principal, collateral).map(term => (
        <span key={term}>
          <UnitText>{term}</UnitText>
        </span>
      ))}
      {note && <span className='text-muted'>{note}</span>}
    </div>
  )
}
