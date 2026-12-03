// What Review shows for a proposal, from the scan, the tip and this browser's saved transactions.
// Opened cold (a reload, a shared link, Back after accepting), the page must never offer a fresh
// "Accept and lend" beside a saved acceptance: it waits until this browser's records are loaded,
// then follows the rules of the proposals' rows (`offerActionState`). Pure, so tests import it.
import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import {
  canStillAccept,
  displayStatus,
  isOpenedOffer,
  lenderSendable,
  type OfferStatus,
  offerTxState,
  type OpenedOfferItem,
  TERM_PASSED_NOTE,
  TIP_UNKNOWN_NOTE,
} from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'

/**
 * What the Accept panel may do:
 * - `ready`: a fresh acceptance;
 * - `unsent`: only broadcast the saved acceptance again, as saved, or, once it can no longer be
 *   sent (`sendable` false), only discard it;
 * - `processing`: nothing, while this browser's acceptance waits for its confirmation;
 * - `waiting`: nothing yet, and why;
 * - `closed`: nothing, and why.
 */
export type AcceptState =
  | { kind: 'ready' }
  | { kind: 'unsent'; record: PrivateTxRecord; sendable: boolean }
  | { kind: 'processing' }
  | { kind: 'waiting'; note: string }
  | { kind: 'closed'; note: string }

/**
 * The page for a proposal: the scan `loading`, or `failed` with nothing loaded; the proposal
 * `missing` from the opened offers addressed to this wallet; `not-pending` any more, with its
 * status; or `open`, with what the Accept panel may do.
 */
export type ReviewEntry =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'missing' }
  | { kind: 'not-pending'; status: OfferStatus }
  | { kind: 'open'; item: OpenedOfferItem; accept: AcceptState }

/** Shown until this browser's saved transactions are loaded. */
export const SAVED_ACCEPTANCE_NOTE = 'Checking this browser for a saved acceptance…'

/** A saved acceptance while the tip is unknown: whether it can still be sent cannot be told. */
export const UNSENT_WITHOUT_TIP_NOTE = `Your transaction was signed but not broadcast. ${TIP_UNKNOWN_NOTE}`

export interface ReviewEntryInput {
  /** The proposal's creation txid, from the page's address. */
  txid: string
  /** The lender's offers from the scan (`usePrivateOffers().data?.lending`), and its error. */
  offers: { data?: PrivateOfferItem[]; isError: boolean }
  /** 0 while unknown. */
  tipHeight: number
  /** This browser's saved transactions (`usePendingTransactions().privateTxs`). */
  privateTxs: PrivateTxRecord[]
  /** Whether `privateTxs` has loaded (`privateTxsLoaded`): until then it may miss a saved one. */
  txsLoaded: boolean
}

/** What the Accept panel of an opened, pending proposal may do. */
function acceptState(
  item: OpenedOfferItem,
  tipHeight: number,
  privateTxs: PrivateTxRecord[],
  txsLoaded: boolean,
): AcceptState {
  if (!txsLoaded) return { kind: 'waiting', note: SAVED_ACCEPTANCE_NOTE }
  // This browser's own acceptance comes first, as on the proposals' rows: the indexer may not
  // show it yet.
  const saved = offerTxState(privateTxs, item.txid, ['private_accept_offer'])
  if (saved?.state === 'unsent') {
    switch (lenderSendable(tipHeight)(saved.record, item)) {
      case 'unknown':
        return { kind: 'waiting', note: UNSENT_WITHOUT_TIP_NOTE }
      case 'expired':
        return { kind: 'unsent', record: saved.record, sendable: false }
      case 'yes':
        return { kind: 'unsent', record: saved.record, sendable: true }
    }
  }
  if (saved?.state === 'processing') return { kind: 'processing' }
  if (tipHeight === 0) return { kind: 'waiting', note: TIP_UNKNOWN_NOTE }
  if (!canStillAccept(item.terms, tipHeight)) return { kind: 'closed', note: TERM_PASSED_NOTE }
  return { kind: 'ready' }
}

/** What Review shows for the proposal `txid`. */
export function reviewEntry({
  txid,
  offers,
  tipHeight,
  privateTxs,
  txsLoaded,
}: ReviewEntryInput): ReviewEntry {
  if (offers.data === undefined) return { kind: offers.isError ? 'failed' : 'loading' }
  const item = offers.data.find(listed => listed.txid === txid)
  if (item === undefined || item.role !== 'lender' || !isOpenedOffer(item)) {
    return { kind: 'missing' }
  }
  if (item.candidate.status !== 'pending') {
    return { kind: 'not-pending', status: displayStatus(item.candidate) }
  }
  return { kind: 'open', item, accept: acceptState(item, tipHeight, privateTxs, txsLoaded) }
}
