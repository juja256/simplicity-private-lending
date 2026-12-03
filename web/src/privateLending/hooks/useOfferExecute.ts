import {
  fetchPrivateCandidate,
  type PrivateCandidateDetails,
  type PrivateUtxo,
  type PrivateUtxoType,
} from '@/api/indexer/private'
import type { AsyncUpdatedPset, UpdatedPset } from '@/lwk/transaction'
import { unspentUtxo } from '@/privateLending/candidate'
import type { PrivateFlowDeps } from '@/privateLending/deps'
import { PRIVATE_API_BASE_URL, usePrivateFlowDeps } from '@/privateLending/hooks/usePrivateFlowDeps'
import { useLoadVerifiedOffer } from '@/privateLending/hooks/usePrivateOffers'
import { usePrivateTransaction } from '@/privateLending/hooks/usePrivateTransaction'
import { syncInSession } from '@/privateLending/lendingKeyHolder'
import { type OpenedOfferItem, PRIVATE_UTXO_LABEL } from '@/privateLending/offerView'
import type { VerifiedOffer } from '@/privateLending/verify'
import type { PrivateTxKind } from '@/providers/pendingTransactions/types'
import { useWallet } from '@/providers/wallet/useWallet'

/** What a build gets, all read at build time. */
export interface FreshOffer {
  /** Fresh deps: the wallet synced just before. */
  deps: PrivateFlowDeps
  /** The offer, loaded fresh through the gate with `deps`. */
  offer: VerifiedOffer
  /** The indexer's candidate, read again (untrusted: the builder checks every outpoint). */
  candidate: PrivateCandidateDetails
  /** The candidate's UTXO the action `requires`: its first unspent one of the type named. */
  utxo: PrivateUtxo
}

/**
 * A UTXO an action needs that is not the first unspent one of a type, such as the loan output a
 * close spent: `find` picks it from the candidate, and `missing` says why nothing is built without
 * it.
 */
export interface RequiredUtxo {
  find: (candidate: PrivateCandidateDetails) => PrivateUtxo | undefined
  missing: string
}

export interface OfferExecuteInput<T> {
  item: OpenedOfferItem
  kind: Exclude<PrivateTxKind, 'private_create_offer'>
  /**
   * The UTXO the action spends: nothing is built unless the indexer lists it unspent now. Or the
   * one a `RequiredUtxo` finds, which must be listed now.
   */
  requires: PrivateUtxoType | RequiredUtxo
  build: (fresh: FreshOffer) => Promise<UpdatedPset<T> | AsyncUpdatedPset<T>>
  /**
   * Must resolve before the transaction is broadcast, after signing and on a retry, such as a
   * check of the tip: when it throws, nothing is broadcast.
   */
  beforeBroadcast?: () => Promise<void>
}

/**
 * The `execute` of an action on a private offer: the build through `usePrivateTransaction`, from
 * what is read at that moment: the wallet synced, the candidate read again with the UTXO the
 * action spends still unspent, and the offer loaded fresh through the gate (never the listed
 * result). The offer's secrets are freed once the transaction is finalized. A new function on
 * every render, so it runs the latest `build`, such as the amount typed a moment ago.
 */
export function useOfferExecute<T>({
  item,
  kind,
  requires,
  build,
  beforeBroadcast,
}: OfferExecuteInput<T>): () => Promise<{ txid: string }> {
  const { syncWallet, getLendingKey } = useWallet()
  const getDeps = usePrivateFlowDeps()
  const loadOffer = useLoadVerifiedOffer()
  const { run } = usePrivateTransaction()

  return async () => {
    // The opened offer holds the offer's secrets: freed once the transaction is finalized.
    const held: { offer?: VerifiedOffer } = {}
    try {
      return await run(
        { kind, offerTxid: item.txid },
        async () => {
          await syncInSession(getLendingKey, syncWallet)
          const candidate = await fetchPrivateCandidate(item.txid, PRIVATE_API_BASE_URL)
          const utxo =
            typeof requires === 'string'
              ? unspentUtxo(candidate, requires)
              : requires.find(candidate)
          if (!utxo) {
            throw new Error(
              typeof requires === 'string'
                ? `The indexer no longer lists this ${PRIVATE_UTXO_LABEL[requires]} as open: it ` +
                    'may have changed since the page loaded.'
                : requires.missing,
            )
          }
          const deps = await getDeps()
          held.offer = await loadOffer(deps, item.txid, item.role)
          return build({ deps, offer: held.offer, candidate, utxo })
        },
        beforeBroadcast,
      )
    } finally {
      held.offer?.opened.free()
    }
  }
}
