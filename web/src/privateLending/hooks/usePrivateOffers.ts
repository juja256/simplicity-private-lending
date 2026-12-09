// The private offers addressed to the connected wallet as lender: `syncOffers` over the indexer,
// with the scan state kept in a `PersistentKv`. The view refetches on every `block_indexed` event
// (`privateQueryKeys.all()`, invalidated by `invalidateEventQueries`). The wallet's own offers, as
// borrower, come from its wallet and the chain instead (`useBorrowerOffers`).
//
// A listed result is only what a past sync found. An action must load its `VerifiedOffer` fresh
// with `useLoadVerifiedOffer`, never trust a listed `verified`. The offers and their terms are
// dropped from the cache when the session ends (`removePrivateSessionQueries`).
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import { ApiError } from '@/api/errors'
import { fetchPrivateCandidate, type PrivateCandidateDetails } from '@/api/indexer/private'
import { privateQueryKeys } from '@/api/indexer/queryKeys'
import { openIdbBackend } from '@/lib/sync-kv/idbBackend'
import { PersistentKv } from '@/lib/sync-kv/persistentKv'
import type { OfferTracking } from '@/privateLending/candidate'
import type { PrivateFlowDeps } from '@/privateLending/deps'
import { openedOffersOf } from '@/privateLending/offerCache'
import { compareItems } from '@/privateLending/offerView'
import {
  loadVerifiedOffer,
  type OfferRole,
  type ScanResult,
  syncOffers,
  withVerifiedOffer,
} from '@/privateLending/scan'
import { kvScanStore, type ScanScope, scanStoreKey } from '@/privateLending/scanStore'
import type { VerifiedOffer } from '@/privateLending/verify'
import { useLwk } from '@/providers/lwk/useLwk'
import { useWallet } from '@/providers/wallet/useWallet'
import type { LendingKey } from '@/wasm/private-lending/private_lending_wasm'

import { privateOfferTermsQueryKey } from './queryKeys'
import { PRIVATE_API_BASE_URL, usePrivateFlowDeps } from './usePrivateFlowDeps'

/** An offer's terms for display, opened through the gate in this session and never stored. */
export interface PrivateOfferTerms {
  /** x-only keys, hex, and their `lk1` texts. */
  borrowerPublicKey: string
  borrowerKeyText: string
  lenderPublicKey: string
  lenderKeyText: string
  collateralAsset: string
  collateralAmount: bigint
  principalAsset: string
  principalAmount: bigint
  repaymentAmount: bigint
  /** `repaymentAmount − principalAmount`, the only interest to show (never the rate in bps). */
  interest: bigint
  /** The loan's expiry, a block height. */
  loanExpirationTime: number
  borrowerNft: string
  lenderNft: string
  /** The borrower's message to the lender, part of the signed terms; undefined for none. */
  message?: string
}

export interface PrivateOfferItem {
  /** The creation txid. */
  txid: string
  role: OfferRole
  result: 'verified' | 'invalid'
  /** Why an invalid offer is invalid: a wasm or gate code. Invalid offers get no actions. */
  code?: string
  /**
   * The offer's tracking (status, outpoints), for display: the indexer's candidate for a lender's
   * offer, the chain walk for a borrower's (`walkOffer`). Untrusted, and null if the indexer does
   * not know the offer, or the chain does not show its creation confirmed.
   */
  candidate: OfferTracking | null
  /**
   * The terms of a verified offer, or null for an invalid one, or if opening it again failed
   * (then it gets no actions either).
   */
  terms: PrivateOfferTerms | null
}

export interface PrivateOffers {
  /** Offers addressed to the wallet's key as lender: the inbox. */
  lending: PrivateOfferItem[]
  /** The block height the scan reached; null before the indexer indexed a block. */
  syncedHeight: number | null
}

const SCAN_DB_NAME = 'simplicity-lending:private-scan'
const SCAN_STORE_NAME = 'kv'
const SCAN_KV_PREFIX = 'scan:'

// Terms of a creation transaction never change: opened once, they are kept in memory for a while.
const TERMS_GC_MS = 30 * 60_000

let scanKv: Promise<PersistentKv> | null = null

/** One `PersistentKv` for every scan state; memory-only where IndexedDB is unavailable. */
export function getScanKv(): Promise<PersistentKv> {
  scanKv ??= (async () => {
    const backend = await openIdbBackend(SCAN_DB_NAME, SCAN_STORE_NAME)
    const kv = new PersistentKv(backend, SCAN_KV_PREFIX, true)
    await kv.hydrate()
    return kv
  })().catch(error => {
    scanKv = null
    throw error
  })
  return scanKv
}

/** The sync running for each scan state (by store key), and the key it runs with. */
const runningSyncs = new Map<string, { key: LendingKey; sync: Promise<unknown> }>()

/**
 * `sync`, one at a time per scan state (`id`, its store key). A caller with the same key joins the
 * running sync (a refetch, or a remount, while it runs). A caller with another key (a new session
 * of the same wallet) waits for that sync to settle, then syncs. Two syncs never write one state
 * concurrently.
 */
export function syncOnce<T>(id: string, key: LendingKey, sync: () => Promise<T>): Promise<T> {
  const running = runningSyncs.get(id)
  if (running?.key === key) return running.sync as Promise<T>
  const settled = running?.sync.then(
    () => {},
    () => {},
  )
  const started = Promise.resolve(settled).then(sync)
  const entry = { key, sync: started }
  runningSyncs.set(id, entry)
  const forget = () => {
    if (runningSyncs.get(id) === entry) runningSyncs.delete(id)
  }
  started.then(forget, forget)
  return started
}

/**
 * The terms of `key`'s offer `txid` as `role`, opened through the session's cache (which owns the
 * opened offer) and cached as a query for a while: terms of a creation never change.
 */
export function fetchTerms(
  queryClient: QueryClient,
  deps: PrivateFlowDeps,
  key: LendingKey,
  network: string,
  txid: string,
  role: OfferRole,
): Promise<PrivateOfferTerms> {
  return queryClient.fetchQuery({
    queryKey: privateOfferTermsQueryKey(
      network,
      PRIVATE_API_BASE_URL,
      key.xOnlyPublicKey(),
      txid,
      role,
    ),
    queryFn: () => openTerms(deps, key, txid, role),
    staleTime: Infinity,
    gcTime: TERMS_GC_MS,
  })
}

async function openTerms(
  deps: PrivateFlowDeps,
  key: LendingKey,
  txid: string,
  role: OfferRole,
): Promise<PrivateOfferTerms> {
  // The session's cache owns the opened offer: only the plain values below are kept.
  return withVerifiedOffer(
    openedOffersOf(key),
    deps,
    key,
    txid,
    role,
    PRIVATE_API_BASE_URL,
    ({ opened }): PrivateOfferTerms => {
      const borrowerPublicKey = opened.borrowerPublicKey()
      const lenderPublicKey = opened.lenderPublicKey()
      const principalAmount = opened.principalAmount()
      const repaymentAmount = opened.repaymentAmount()
      const message = opened.message()
      return {
        borrowerPublicKey,
        borrowerKeyText: deps.wasm.encodeLendingKey(borrowerPublicKey),
        lenderPublicKey,
        lenderKeyText: deps.wasm.encodeLendingKey(lenderPublicKey),
        collateralAsset: opened.collateralAsset(),
        collateralAmount: opened.collateralAmount(),
        principalAsset: opened.principalAsset(),
        principalAmount,
        repaymentAmount,
        interest: repaymentAmount - principalAmount,
        loanExpirationTime: opened.loanExpirationTime(),
        borrowerNft: opened.borrowerNft(),
        lenderNft: opened.lenderNft(),
        ...(message === undefined ? {} : { message }),
      }
    },
  )
}

async function fetchCandidate(txid: string): Promise<PrivateCandidateDetails | null> {
  try {
    return await fetchPrivateCandidate(txid, PRIVATE_API_BASE_URL)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

async function offerItem(
  queryClient: QueryClient,
  deps: PrivateFlowDeps,
  key: LendingKey,
  network: string,
  txid: string,
  scanned: ScanResult,
): Promise<PrivateOfferItem> {
  const terms =
    scanned.result !== 'verified'
      ? Promise.resolve(null)
      : fetchTerms(queryClient, deps, key, network, txid, scanned.role).catch(error => {
          console.warn(`private offer ${txid}: could not open it again`, error)
          return null
        })
  const [candidate, openedTerms] = await Promise.all([fetchCandidate(txid), terms])
  return {
    txid,
    role: scanned.role,
    result: scanned.result,
    ...(scanned.result === 'invalid' ? { code: scanned.code } : {}),
    candidate,
    terms: openedTerms,
  }
}

/**
 * The offers addressed to the wallet as lender. Each run syncs from the stored height (joining a
 * sync already running for this scan state), then fetches the candidate of every offer found and
 * opens the verified ones not opened yet. Enabled only while a private-capable wallet is ready. A failed
 * sync saves nothing and surfaces as the query's error. Only network errors are retried, so a key
 * freed by a disconnect mid-sync fails cleanly once.
 */
export function usePrivateOffers() {
  const { network } = useLwk()
  const { isReady, privateCapable, scriptPubkey, getLendingKey } = useWallet()
  const getDeps = usePrivateFlowDeps()
  const queryClient = useQueryClient()

  return useQuery({
    queryKey: privateQueryKeys.offers(network, PRIVATE_API_BASE_URL, scriptPubkey ?? ''),
    enabled: isReady && privateCapable && scriptPubkey !== null,
    queryFn: async (): Promise<PrivateOffers> => {
      const session = getLendingKey()
      const [deps, key, kv] = await Promise.all([getDeps(), session, getScanKv()])
      const scope: ScanScope = { network, apiBaseUrl: PRIVATE_API_BASE_URL }
      const state = await syncOnce(scanStoreKey(scope, key.xOnlyPublicKey()), key, () =>
        syncOffers(deps, key, scope.apiBaseUrl, kvScanStore(kv, scope), openedOffersOf(key)),
      )
      // The session may have ended during the sync, and its private cache been dropped: then no
      // terms may be opened into the cache. Within one session `getLendingKey` returns the same
      // promise, so a different promise means another session, or none.
      const current = getLendingKey()
      if (current !== session) {
        current.catch(() => {})
        throw new Error('The wallet session ended during the sync')
      }
      const items = await Promise.all(
        Object.entries(state.offers).map(([txid, scanned]) =>
          offerItem(queryClient, deps, key, network, txid, scanned),
        ),
      )
      return { lending: items.sort(compareItems), syncedHeight: state.syncedHeight }
    },
  })
}

/**
 * Loads an offer's `VerifiedOffer` fresh, for an action: fetches its creation transaction from the
 * indexer and opens it through the gate with the session's lending key. Pass the same `deps` the
 * builder gets. Throws `PrivateOfferError` if it does not verify (now).
 */
export function useLoadVerifiedOffer(): (
  deps: PrivateFlowDeps,
  txid: string,
  role: OfferRole,
) => Promise<VerifiedOffer> {
  const { getLendingKey } = useWallet()
  return useCallback(
    async (deps, txid, role) =>
      loadVerifiedOffer(deps, await getLendingKey(), txid, role, PRIVATE_API_BASE_URL),
    [getLendingKey],
  )
}
