import { Spinner } from '@heroui/react'
import type { ComponentProps } from 'react'

import StatusPill from '@/components/StatusPill'
import type { OfferStatus } from '@/privateLending/offerView'

type Tone = ComponentProps<typeof StatusPill>['tone']

/** Each status in a pill's tone, mapped from the chip colours it had (spec 5.2's three tones). */
const OFFER_STATUS_PILL: Record<OfferStatus, { tone: Tone; label: string }> = {
  active: { tone: 'good', label: 'Active' },
  pending: { tone: 'warning', label: 'Open proposal' },
  repaid: { tone: 'good', label: 'Repaid' },
  liquidated: { tone: 'warning', label: 'Liquidated' },
  cancelled: { tone: 'neutral', label: 'Cancelled' },
  claimed: { tone: 'neutral', label: 'Claimed' },
}

interface OfferStatusChipProps {
  status: OfferStatus
  isProcessing?: boolean
}

/** An offer's status as a `StatusPill`, or "Processing..." while its transaction waits. */
export function OfferStatusChip({ status, isProcessing }: OfferStatusChipProps) {
  if (isProcessing) {
    return (
      <StatusPill tone='neutral' icon={<Spinner size='sm' color='current' className='size-3' />}>
        Processing...
      </StatusPill>
    )
  }
  const { tone, label } = OFFER_STATUS_PILL[status]
  return <StatusPill tone={tone}>{label}</StatusPill>
}
