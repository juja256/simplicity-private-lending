// What Repay shows for a loan, from the scan, the tip, this browser's saved payments and the loan's
// read. Opened cold (a reload, a shared link, Back after paying), the page must never offer a fresh
// "Pay" beside a saved payment, and must always reach a saved one to broadcast it again or discard
// it, even on a loan that closed since: it waits until this browser's records are loaded, then puts
// the saved payment first, as the row of My loans that links here does (`offerActionState`). Pure,
// so tests import it.
import { asBorrowerError } from '@/privateLending/borrowerErrors'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import {
  borrowerSendable,
  type BorrowerStatus,
  borrowerStatus,
  borrowerView,
  isOpenedOffer,
  offerTxState,
  type OpenedOfferItem,
  UNSENT_WITHOUT_TIP_NOTE,
} from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { ErrorHandler } from '@/utils/errorHandler'

/** The kinds the Repay page saves: an installment, or the full repayment. */
export const REPAY_TX_KINDS = ['private_installment', 'private_repay_offer'] as const

/**
 * What the payment panel may do:
 * - `ready`: a fresh payment;
 * - `unsent`: only broadcast the saved payment again, as saved, or, once it can no longer be sent
 *   (`sendable` false), only discard it;
 * - `processing`: nothing, while this browser's payment waits for its confirmation;
 * - `waiting`: nothing yet, and why;
 * - `blocked`: nothing, and why.
 */
export type PayState =
  | { kind: 'ready' }
  | { kind: 'unsent'; record: PrivateTxRecord; sendable: boolean }
  | { kind: 'processing' }
  | { kind: 'waiting'; note: string }
  | { kind: 'blocked'; note: string }

/** How a loan that takes no payment ended, or that it never started. */
export type ClosedStatus = Exclude<BorrowerStatus, { kind: 'active' } | { kind: 'accepted' }>

/**
 * The page for a loan: the scan `loading`, or `failed` with nothing loaded; the loan `missing` from
 * the opened offers this wallet borrowed; `closed`, with its status; or `open`, with what the
 * payment panel may do.
 */
export type RepayEntry =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'missing' }
  | { kind: 'closed'; status: ClosedStatus }
  | { kind: 'open'; item: OpenedOfferItem; pay: PayState }

/** Shown until this browser's saved transactions are loaded. */
export const SAVED_PAYMENT_NOTE = 'Checking this browser for a saved payment…'

/** Why an accepted loan takes no payment yet. */
export const RECEIVE_FIRST_NOTE =
  'Receive your principal first: once you repay, it can no longer be received.'

/** Why an active loan whose loan output the indexer lists spent takes no payment. */
export const LOAN_NOT_LISTED_NOTE = 'The indexer no longer lists this loan as open.'

export interface RepayEntryInput {
  /** The loan's creation txid, from the page's address. */
  txid: string
  /** The borrower's offers from the scan (`usePrivateOffers().data?.borrowing`), and its error. */
  offers: { data?: PrivateOfferItem[]; isError: boolean }
  /** 0 while unknown. */
  tipHeight: number
  /** This browser's saved transactions (`usePendingTransactions().privateTxs`). */
  privateTxs: PrivateTxRecord[]
  /** Whether `privateTxs` has loaded (`privateTxsLoaded`): until then it may miss a saved one. */
  txsLoaded: boolean
  /** The loan's read (`useLoan`): its figures, or why the read failed (`useReadError`). */
  loan: { figures?: LoanFigures; error?: Error }
}

/**
 * What Repay shows for the loan `txid`, in this order: the scan; the loan among the opened ones
 * this wallet borrowed; this browser's records loaded; its saved payment, then its payment that
 * confirms, whatever the loan's status; the status, where only an active loan takes a payment; what
 * My loans would offer (`borrowerView`); and the loan's read.
 */
export function repayEntry({
  txid,
  offers,
  tipHeight,
  privateTxs,
  txsLoaded,
  loan,
}: RepayEntryInput): RepayEntry {
  if (offers.data === undefined) return { kind: offers.isError ? 'failed' : 'loading' }
  const item = offers.data.find(listed => listed.txid === txid)
  if (item === undefined || item.role !== 'borrower' || !isOpenedOffer(item)) {
    return { kind: 'missing' }
  }
  const open = (pay: PayState): RepayEntry => ({ kind: 'open', item, pay })

  if (!txsLoaded) return open({ kind: 'waiting', note: SAVED_PAYMENT_NOTE })
  // This browser's own payment comes first, whatever the loan's status: the indexer may not show
  // it yet, and one saved on a loan that closed since must still be reached, to be discarded.
  const saved = offerTxState(privateTxs, item.txid, REPAY_TX_KINDS)
  if (saved?.state === 'unsent') {
    switch (borrowerSendable(tipHeight)(saved.record, item)) {
      case 'unknown':
        return open({ kind: 'waiting', note: UNSENT_WITHOUT_TIP_NOTE })
      case 'expired':
        return open({ kind: 'unsent', record: saved.record, sendable: false })
      case 'yes':
        return open({ kind: 'unsent', record: saved.record, sendable: true })
    }
  }
  if (saved?.state === 'processing') return open({ kind: 'processing' })

  const status = borrowerStatus(item, tipHeight, loan.figures)
  if (status.kind === 'accepted') return open({ kind: 'blocked', note: RECEIVE_FIRST_NOTE })
  if (status.kind !== 'active') return { kind: 'closed', status }
  const view = borrowerView(item, tipHeight, loan.figures)
  if (view.action !== 'repay') {
    return open({
      kind: 'blocked',
      note: typeof view.note === 'string' ? view.note : LOAN_NOT_LISTED_NOTE,
    })
  }
  if (loan.figures !== undefined) return open({ kind: 'ready' })
  return open(
    loan.error === undefined
      ? { kind: 'waiting', note: 'Reading the loan…' }
      : {
          kind: 'blocked',
          note: `The loan could not be read: ${ErrorHandler.describe(asBorrowerError(loan.error))}`,
        },
  )
}
