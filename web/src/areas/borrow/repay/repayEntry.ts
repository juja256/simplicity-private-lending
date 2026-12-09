// What Repay shows for a loan, from the scan, the tip, this browser's saved payments and the loan's
// read. Opened cold (a reload, a shared link, Back after paying), the page must never offer a fresh
// "Pay" beside a saved payment, and must always reach a saved one to broadcast it again or discard
// it, even on a loan that closed since: it waits until this browser's records are loaded, then puts
// the saved payment first, as the row of My loans that links here does (`offerActionState`). Without
// the loan (the scan failed, or its terms did not open this sync), a saved payment is still reached,
// to broadcast again as saved or discard, never to build. Pure, so tests import it.
import { asBorrowerError } from '@/privateLending/borrowerErrors'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import {
  blockedNote,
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
 * A payment this browser saved and did not send, reached without the loan: `sendable` when it may
 * be broadcast again as saved, the full repayment, whose broadcast checks nothing of the loan;
 * otherwise only discarded, an installment, whose term is checked before its broadcast.
 */
export interface SavedWithoutLoan {
  record: PrivateTxRecord
  sendable: boolean
}

/**
 * Why a saved installment reached without the loan can only be discarded there: the check before
 * its broadcast (`checkInstallmentTerm`) needs the loan's term. The notice adds "It can only be
 * discarded."
 */
export const SAVED_INSTALLMENT_WITHOUT_LOAN_NOTE =
  'Until the loan loads, its term cannot be checked before sending.'

/**
 * The page for a loan: the scan `loading`, or `failed` with nothing loaded; the loan `unopened`,
 * this wallet's but its terms not opened this sync, with why (`blockedNote`); the loan `missing`
 * from the offers this wallet borrowed; `closed`, with its status; or `open`, with what the payment
 * panel may do. Without the loan (`failed`, `unopened`), `saved` is this browser's saved payment of
 * it, once its records are loaded.
 */
export type RepayEntry =
  | { kind: 'loading' }
  | { kind: 'failed'; saved: SavedWithoutLoan | null }
  | { kind: 'unopened'; note: string; saved: SavedWithoutLoan | null }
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
 * This browser's saved, unsent payment of `txid`, reached without the loan, once its records are
 * loaded: a full repayment to broadcast again or discard, an installment only to discard.
 */
function savedWithoutLoan(
  privateTxs: PrivateTxRecord[],
  txid: string,
  txsLoaded: boolean,
): SavedWithoutLoan | null {
  if (!txsLoaded) return null
  const saved = offerTxState(privateTxs, txid, REPAY_TX_KINDS)
  if (saved?.state !== 'unsent') return null
  return { record: saved.record, sendable: saved.record.kind === 'private_repay_offer' }
}

/**
 * What Repay shows for the loan `txid`, in this order: the scan, which reaches a saved payment
 * when it failed; the loan among the offers this wallet borrowed, one whose terms did not open
 * reaching a saved payment too; this browser's records loaded; its saved payment, then its
 * payment that confirms, whatever the loan's status; the status, where only an active loan takes a
 * payment; what My loans would offer (`borrowerView`); and the loan's read.
 */
export function repayEntry({
  txid,
  offers,
  tipHeight,
  privateTxs,
  txsLoaded,
  loan,
}: RepayEntryInput): RepayEntry {
  if (offers.data === undefined) {
    return offers.isError
      ? { kind: 'failed', saved: savedWithoutLoan(privateTxs, txid, txsLoaded) }
      : { kind: 'loading' }
  }
  const item = offers.data.find(listed => listed.txid === txid)
  if (item === undefined || item.role !== 'borrower') return { kind: 'missing' }
  const note = blockedNote(item)
  if (item.result === 'verified' && item.terms === null && note !== null) {
    return { kind: 'unopened', note, saved: savedWithoutLoan(privateTxs, txid, txsLoaded) }
  }
  if (!isOpenedOffer(item)) return { kind: 'missing' }
  const open = (pay: PayState): RepayEntry => ({ kind: 'open', item, pay })

  if (!txsLoaded) return open({ kind: 'waiting', note: SAVED_PAYMENT_NOTE })
  // This browser's own payment comes first, whatever the loan's status: the indexer may not show
  // it yet, and one saved on a loan that closed since must still be reached, to be discarded. A
  // sent one holds the page until the indexer shows it confirmed, or it is final.
  const saved = offerTxState(privateTxs, item.txid, REPAY_TX_KINDS, item.candidate)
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

/**
 * The loan's figures the payment panel may state: those of a loan that takes payments (active, or
 * accepted with its principal waiting), and none of one that ended. A loan that ended is reached
 * only for a payment this browser saved or sends, and its last loan output (`latestLoanUtxo`) is no
 * longer its debt or its collateral: a saved full repayment on a loan liquidated since must not
 * read "Collateral back to you" with what the lender took.
 */
export function panelFigures(
  status: BorrowerStatus,
  figures: LoanFigures | undefined,
): LoanFigures | undefined {
  return takesPayments(status) ? figures : undefined
}

/** The loan takes payments: active, or accepted with its principal waiting. */
function takesPayments(status: BorrowerStatus): boolean {
  return status.kind === 'active' || status.kind === 'accepted'
}

/**
 * What the payment panel says while it has no figures of the loan: that it is reading them, that
 * their read failed (`error`), or nothing for a loan that ended, whose figures it never gets
 * (`panelFigures`): the page's note says why that loan takes no payment.
 */
export function loanReadNote(status: BorrowerStatus, error: unknown): 'reading' | 'failed' | null {
  if (!takesPayments(status)) return null
  return error === undefined ? 'reading' : 'failed'
}
