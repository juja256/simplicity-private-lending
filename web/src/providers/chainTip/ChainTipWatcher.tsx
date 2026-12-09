import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { fetchLatestBlockHeight } from '@/api/esplora/methods'
import { privateBorrowerOffersRoot, privateLoanRoot } from '@/privateLending/hooks/queryKeys'
import { useWallet } from '@/providers/wallet/useWallet'

import { watchTip } from './watchTip'

/**
 * Refreshes the borrower's offers and the loans read from the chain on each new chain tip from
 * Esplora (`watchTip`), while a private-capable wallet is ready: they stay live without the app's
 * indexer. The first tip seen only sets the baseline: the views just loaded at it. Rendered inside
 * the wallet.
 */
export function ChainTipWatcher(): null {
  const queryClient = useQueryClient()
  const { isReady, privateCapable } = useWallet()
  const watching = isReady && privateCapable

  useEffect(() => {
    if (!watching) return
    let baseline = true
    return watchTip(
      () => fetchLatestBlockHeight(),
      () => {
        if (baseline) {
          baseline = false
          return
        }
        void queryClient.invalidateQueries({ queryKey: privateBorrowerOffersRoot() })
        void queryClient.invalidateQueries({ queryKey: privateLoanRoot() })
      },
    )
  }, [watching, queryClient])

  return null
}
