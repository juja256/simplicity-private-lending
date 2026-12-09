import { useEffect } from 'react'

import { isConfirming, walletLags } from '@/areas/walletBalance'
import { useLatestRef } from '@/hooks/useLatestRef'
import { useIndexedBlock } from '@/providers/indexerEvents/useIndexedBlock'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'

import { useWallet } from './useWallet'

/** How often the wallet scans again while it trails a block the app saw (`walletLags`). */
const LAG_RESCAN_MS = 10_000
/** How many scans it runs for that before it leaves the wallet to its minute's poll. */
const LAG_RESCANS = 6

/**
 * Scans the wallet for the block that confirms a transaction the app sent, rather than at the
 * minute's poll: on each block the indexer reports while one waits (`isConfirming`), when the
 * saved transactions' confirmations and the offers refetch too (`invalidateEventQueries`); and
 * every `LAG_RESCAN_MS` while the wallet trails a block esplora already reported (`walletLags`):
 * the indexer, esplora and the wallet's scan each see a block at their own moment. Rendered inside
 * the wallet, the indexer's events and the saved transactions.
 */
export function RescanOnBlock(): null {
  const block = useIndexedBlock()
  const { isReady, unconfirmedCoins, rescan } = useWallet()
  const { privateTxs } = usePendingTransactions()
  const confirmingRef = useLatestRef(isReady && isConfirming(unconfirmedCoins, privateTxs))
  const lags = isReady && walletLags(unconfirmedCoins, privateTxs)

  useEffect(() => {
    if (block !== null && confirmingRef.current) rescan()
  }, [block, confirmingRef, rescan])

  useEffect(() => {
    if (!lags) return
    let left = LAG_RESCANS - 1
    rescan()
    const id = setInterval(() => {
      rescan()
      if (--left === 0) clearInterval(id)
    }, LAG_RESCAN_MS)
    return () => clearInterval(id)
  }, [lags, rescan])

  return null
}
