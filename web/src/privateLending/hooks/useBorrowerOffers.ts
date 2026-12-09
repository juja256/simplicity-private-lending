// The connected wallet's own private offers, as borrower: found in its wallet's history and
// walked on the chain through Esplora (`borrowerOffers`), never through the app's indexer. The
// verification results are kept in the scan `PersistentKv` under the borrower's own store key.
//
// A listed result is only what a past sync found. An action must load its `VerifiedOffer` fresh
// with `useLoadVerifiedOffer`, never trust a listed `verified`. The list and the terms are dropped
// with the session (`removePrivateSessionQueries`).
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { esploraChainReader } from '@/privateLending/esploraChain'
import { openedOffersOf } from '@/privateLending/offerCache'
import { borrowerScanStoreKey, kvBorrowerStore } from '@/privateLending/scanStore'
import { borrowerOffers } from '@/privateLending/walletOffers'
import { useLwk } from '@/providers/lwk/useLwk'
import { useWallet } from '@/providers/wallet/useWallet'

import { privateBorrowerOffersQueryKey } from './queryKeys'
import { usePrivateFlowDeps } from './usePrivateFlowDeps'
import { fetchTerms, getScanKv, syncOnce } from './usePrivateOffers'

/**
 * The wallet's own offers, newest first, each with its tracking walked on the chain, and the chain
 * tip the walks saw (`syncedHeight`). Enabled as `usePrivateOffers` is; a failed run saves nothing
 * new and surfaces as the query's error.
 */
export function useBorrowerOffers() {
  const { network } = useLwk()
  const { isReady, privateCapable, scriptPubkey, getLendingKey } = useWallet()
  const getDeps = usePrivateFlowDeps()
  const queryClient = useQueryClient()

  return useQuery({
    queryKey: privateBorrowerOffersQueryKey(network, scriptPubkey ?? ''),
    enabled: isReady && privateCapable && scriptPubkey !== null,
    queryFn: async () => {
      const session = getLendingKey()
      const [deps, key, kv] = await Promise.all([getDeps(), session, getScanKv()])
      // The session may end during the run, and its private cache be dropped: then no offer may
      // be opened into the cache. Within one session `getLendingKey` returns the same promise.
      const ensureSession = () => {
        const current = getLendingKey()
        if (current === session) return
        current.catch(() => {})
        throw new Error('The wallet session ended during the sync')
      }
      const result = await syncOnce(borrowerScanStoreKey(network, key.xOnlyPublicKey()), key, () =>
        borrowerOffers(
          deps,
          key,
          kvBorrowerStore(kv, network),
          esploraChainReader(deps),
          openedOffersOf(key),
          txid => {
            ensureSession()
            return fetchTerms(queryClient, deps, key, network, txid, 'borrower').catch(error => {
              console.warn(`private offer ${txid}: could not open it again`, error)
              return null
            })
          },
        ),
      )
      ensureSession()
      return result
    },
  })
}
