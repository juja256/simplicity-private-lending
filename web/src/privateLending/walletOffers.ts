// The borrower's own offers, found in its wallet's history rather than through the indexer: every
// creation a borrower made spends its coins and pays output 0, the borrower NFT, to its wallet.
// That is also the ownership filter: a transaction that does not pay the wallet is never looked
// at. A creation that pays it is recognised from the transaction alone (`isOwnCreation`), then
// opened through the verification gate with the wallet's own copy, so nothing is fetched.
//
// The store keeps what the lender's scan store keeps (`./scanStore`): each offer's verification
// result, never terms or secrets. It is a cache: a fresh browser finds the same offers again
// from the wallet's history.
import type { Wollet } from 'lwk_wasm'

import { CREATION_OUTPUT } from '@/simplicity/private-lending/layout'
import type { LendingKey } from '@/wasm/private-lending/private_lending_wasm'

import type { PrivateFlowDeps } from './deps'
import type { OpenedOfferCache } from './offerCache'
import {
  INDETERMINATE_CODES,
  openInRoles,
  passes,
  type ScanResult,
  type ScanState,
  type ScanStore,
} from './scan'

/** A confirmed wallet transaction that may be a creation of the borrower's. */
export interface WalletCreation {
  txid: string
  /** The transaction, consensus-encoded hex. */
  hex: string
  /** The block height that confirmed it. */
  height: number
}

/**
 * The wallet's confirmed transactions that pay output 0 to the wallet and have a creation's
 * outputs, newest first. A transaction in the mempool waits for its block, as the indexer's
 * candidates do.
 */
export function walletCreations(wollet: Pick<Wollet, 'transactions'>): WalletCreation[] {
  const creations: WalletCreation[] = []
  for (const walletTx of wollet.transactions()) {
    try {
      const height = walletTx.height()
      if (height === undefined) continue
      const outputs = walletTx.outputs()
      let paysWallet = false
      try {
        if (outputs.length <= CREATION_OUTPUT.carrySupply) continue
        const first = outputs[CREATION_OUTPUT.borrowerNft].get()
        paysWallet = first !== undefined
        first?.free()
      } finally {
        for (const output of outputs) output.free()
      }
      if (!paysWallet) continue
      const tx = walletTx.tx()
      try {
        creations.push({ txid: tx.txid().toString(), hex: tx.toString(), height })
      } finally {
        tx.free()
      }
    } finally {
      walletTx.free()
    }
  }
  return creations.sort((a, b) => b.height - a.height)
}

/**
 * The borrower's offers among `creations`, from the stored state, saved and returned. A creation
 * not in the state, or in it with an indeterminate result (`INDETERMINATE_CODES`), is checked: one
 * that is not `key`'s (`isOwnCreation`) stores nothing; one that is is opened through the gate as
 * borrower and stored verified or invalid. `syncedHeight` is the highest creation height seen. A
 * creation the wallet no longer lists keeps its stored result.
 *
 * With a `cache`, every offer that verifies is kept opened in it, and the borrower's offers the
 * state no longer lists are freed from it at the end.
 */
export async function syncBorrowerOffers(
  deps: PrivateFlowDeps,
  key: LendingKey,
  creations: readonly WalletCreation[],
  store: ScanStore,
  cache?: OpenedOfferCache,
): Promise<ScanState> {
  const pubkey = key.xOnlyPublicKey()
  const stored = await store.get(pubkey)
  const offers: Record<string, ScanResult> = Object.fromEntries(
    Object.entries(stored?.offers ?? {}).filter(([, offer]) => offer.role === 'borrower'),
  )
  let syncedHeight = stored?.syncedHeight ?? null

  for (const creation of creations) {
    syncedHeight = Math.max(syncedHeight ?? creation.height, creation.height)
    const known = offers[creation.txid]
    if (
      known !== undefined &&
      !(known.result === 'invalid' && INDETERMINATE_CODES.has(known.code))
    ) {
      continue
    }
    if (!passes(() => deps.wasm.isOwnCreation(key, creation.hex))) continue
    const result = await openInRoles(deps, key, creation.txid, creation.hex, ['borrower'], cache)
    if (result === undefined) delete offers[creation.txid]
    else offers[creation.txid] = result
  }

  const state: ScanState = { syncedHeight, offers }
  await store.set(pubkey, state)
  cache?.retain(Object.keys(offers), 'borrower')
  return state
}
