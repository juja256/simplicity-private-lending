// The lenders a borrower can propose to: the directory's verified entries with terms for the
// configured pair, never the session's own key.
import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'

import { shownName } from '@/areas/lend/displayName'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { privateLendingWasmQueryKey } from '@/privateLending/hooks/queryKeys'
import { useDirectory } from '@/privateLending/hooks/useDirectory'
import { useKeyTextOf } from '@/privateLending/hooks/useKeyTextOf'
import { useLendingKeyIdentity } from '@/privateLending/hooks/usePrivateFlowDeps'
import { findPairTerms, type PairTermsInput, type TermsPair } from '@/privateLending/lenderTerms'
import { getPrivateLendingWasm, type PrivateLendingWasm } from '@/privateLending/wasm'
import { normalizeHex } from '@/utils/hex'

import { lendersPending } from './chooseLender'

export const PAIR: TermsPair = {
  collateral: NETWORK_CONFIG.collateralAsset,
  principal: NETWORK_CONFIG.principalAsset,
}

export interface Lender {
  /** The x-only key, lowercase. */
  pubkey: string
  /** The key's `lk1` text. */
  keyText: string
  /**
   * Chosen by whoever holds the key, as `shownName` shows it (empty when nothing visible is left of
   * it): show it inside <bdi>, next to the key.
   */
  name: string
  /** The verified terms for the configured pair. */
  pair: PairTermsInput
  /** Unix seconds; null when the indexer gives no time. Not signed. */
  publishedAt: number | null
}

/** Why the lenders are not known yet. */
export type LendersPending =
  | { kind: 'loading' }
  | { kind: 'directory-error'; error: Error; retry: () => void }
  | { kind: 'identity-error'; error: Error }
  | { kind: 'wasm-error'; error: Error }

/**
 * The lenders in the directory's order, once the directory, the session's own key and the wasm
 * are known (`pending` until then), with the count of other keys' entries that did not verify and
 * whether the session's own entry was left out of the list.
 * Directory entries are untrusted: only verified terms are used, and only their configured pair.
 * The session's own key is left out of both locally: the indexer is never asked for its entry.
 */
export function useLenders(): {
  lenders: Lender[]
  hiddenCount: number
  /**
   * Whether the session's own entry would have been listed (it verified, with terms for the pair):
   * an empty list then has no *other* lender.
   */
  ownLeftOut: boolean
  ownKey: string | undefined
  /** Loaded once `pending` is null. */
  wasm: PrivateLendingWasm | undefined
  pending: LendersPending | null
  /**
   * The name of an x-only key's verified directory entry, with terms for the pair or not, as
   * `shownName` shows it; undefined for a key with no entry, one that did not verify, or one whose
   * name shows nothing.
   */
  entryOf: (pubkey: string) => { name: string } | undefined
  /** Whether the directory lists an entry of an x-only key that did not verify. */
  isHidden: (pubkey: string) => boolean
} {
  const { directory, lenders: verified, hiddenKeys, lookup } = useDirectory()
  const identity = useLendingKeyIdentity()
  const keyTextOf = useKeyTextOf()
  const wasm = useQuery({
    queryKey: privateLendingWasmQueryKey(),
    queryFn: getPrivateLendingWasm,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  const ownKey = identity.data?.pubkey.toLowerCase()

  const lenders = useMemo(
    () =>
      verified.flatMap(({ entry, terms }): Lender[] => {
        const pubkey = normalizeHex(entry.pubkey)
        const keyText = keyTextOf(pubkey)
        const pair = findPairTerms(terms, PAIR)
        if (!keyText || pair === undefined || pubkey === ownKey) return []
        return [
          {
            pubkey,
            keyText,
            name: shownName(entry.display_name) ?? '',
            pair,
            publishedAt: entry.terms_published_at,
          },
        ]
      }),
    [verified, keyTextOf, ownKey],
  )

  const hiddenCount = hiddenKeys.filter(pubkey => pubkey !== ownKey).length
  const ownLeftOut = useMemo(
    () =>
      ownKey !== undefined &&
      verified.some(
        ({ entry, terms }) =>
          normalizeHex(entry.pubkey) === ownKey && findPairTerms(terms, PAIR) !== undefined,
      ),
    [verified, ownKey],
  )

  const entryOf = useCallback(
    (pubkey: string) => {
      const name = shownName(lookup(pubkey)?.display_name)
      return name === undefined ? undefined : { name }
    },
    [lookup],
  )

  const isHidden = useCallback(
    (pubkey: string) => hiddenKeys.includes(normalizeHex(pubkey)),
    [hiddenKeys],
  )

  const pending = lendersPending({
    identityError: identity.error,
    wasmError: wasm.error,
    wasmLoaded: wasm.data !== undefined,
    directory: { loaded: directory.data !== undefined, error: directory.error },
    retryDirectory: () => void directory.refetch(),
    ownKey,
  })

  return { lenders, hiddenCount, ownLeftOut, ownKey, wasm: wasm.data, pending, entryOf, isHidden }
}
