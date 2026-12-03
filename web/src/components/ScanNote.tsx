import { Spinner } from '@heroui/react'

import { GROUP_LOCALE } from '@/utils/decimalText'

/**
 * What the note reads of the offers' scan (`usePrivateOffers`): how far it reached, and whether it
 * refreshes. Plain values, so the dev fixtures can give one.
 */
export interface ScanProgress {
  /** Undefined until the scan's first answer. */
  data: { syncedHeight: number | null } | undefined
  isFetching: boolean
}

/** How far the scan of the offers reached, with a spinner while it refreshes. */
export function ScanNote({ offers }: { offers: ScanProgress }) {
  if (!offers.data) return null
  const { syncedHeight } = offers.data
  return (
    <span className='text-muted text-note inline-flex items-center gap-2'>
      {offers.isFetching && <Spinner size='sm' />}
      {syncedHeight === null
        ? 'Nothing indexed yet'
        : `Scanned to block ${syncedHeight.toLocaleString(GROUP_LOCALE)}`}
    </span>
  )
}
