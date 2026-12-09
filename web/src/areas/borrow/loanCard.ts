// My loans' rules (spec 6.3): each loan as a card in the borrower's words (its title, its pill, the
// loan line that names it, what it owes and holds, its action) and the totals over the loans; its
// collateral in the unit the wallet menu chose (`AmountFormat`). Pure, so tests import it: it takes
// only types from the hooks.
import type { ReactNode } from 'react'

import type { AmountFormat } from '@/areas/amountFormat'
import type { PairAsset } from '@/constants/resolve-network-config'
import { unspentUtxo } from '@/privateLending/candidate'
import type { CollateralLeft } from '@/privateLending/collateralFigures'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import { formatAprBps, type TermsPair } from '@/privateLending/lenderTerms'
import {
  type BorrowerAction,
  type BorrowerStatus,
  borrowerStatus,
  borrowerView,
  creationExpiredNote,
  creationSendable,
  isOpenedOffer,
  type OfferActionState,
  type OfferTxState,
  type OfferView,
  type OpenedOfferItem,
  TIP_UNKNOWN_NOTE,
} from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { formatBlockSpan, formatDays, formatHeight, formatPrincipalUnits } from '@/utils/format'

import type { ActionVariant, FigureView, PillView } from '../viewTypes'
import { dueWords, termEnd } from './repay/repayFacts'

/**
 * A card's title, which the view writes: "Waiting for <name>", "<name> accepted", "<name>", each
 * name in `<bdi>`, or without a name "Waiting for the lender", "The lender accepted" and "Your
 * loan"; and a loan this wallet could not open.
 */
export type CardTitle =
  | { kind: 'waiting' | 'accepted' | 'named'; name?: string }
  | { kind: 'unopened' }

/**
 * A line of a card: text, or a sentence around the lender's directory name, which the view sets in
 * `<bdi>`: the name is its owner's choice.
 */
export type CardLine = string | { before: string; name: string; after: string }

/** A card's line as one string: as it reads, and its key in the list. */
export function cardLineText(line: CardLine): string {
  return typeof line === 'string' ? line : `${line.before}${line.name}${line.after}`
}

/** A loan's card, as text. */
export interface LoanCardView {
  title: CardTitle
  /**
   * The lender's `lk1` key, shown short under the title: a name is never an identity, and two
   * loans to keys without one must read apart. Absent for a loan this wallet could not open.
   */
  lenderKey?: string
  pill?: PillView
  /** "5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days.": the loan, named so in every state. */
  loanLine?: string
  lines: CardLine[]
  /** An active loan read: what it still owes, what it repaid of the whole, and that as 0 to 1. */
  owed?: { owed: string; repaid: string; ratio: number }
  /** An active loan's collateral, released and still locked. */
  collateral?: FigureView[]
}

/** The offer's amounts, in base units, and its expiry, a block height. */
export interface CardTerms {
  principal: bigint
  collateral: bigint
  repayment: bigint
  expiry: number
}

export interface LoanCardSource {
  /** `borrowerStatus`; null: the item did not open (`isOpenedOffer`). */
  status: BorrowerStatus | null
  /** Its terms, when they are open and use the configured pair. */
  terms?: CardTerms
  /** The creation height, from the chain walk. */
  createdAt?: number
  /** The APR the amounts and the term give, and the term in days, once they can be counted. */
  aprBps?: bigint
  termDays?: number
  /** The loan's figures once read (`useLoans`), and why its read failed, in words. */
  loan?: LoanFigures
  loanError?: string
  /** `useCollateralLeft` of an active loan. */
  collateral: CollateralLeft
  /** The lender's verified directory name. */
  name?: string
  /** The lender's `lk1` key, from the loan's terms. */
  lenderKey?: string
  /** The chain tip, or 0 while unknown. */
  tipHeight: number
  /** When the tip was read: the card's dates count from it, at a block a minute. */
  nowMs: number
  /** The time zone the card's dates are written in; the browser's when absent. */
  timeZone?: string
  /** `blockedNote`: why an item that did not open gets no action. */
  blockedNote?: string | null
}

type Asset = Pick<PairAsset, 'decimals' | 'symbol'>

/** Principal base units with the symbol: `"5,000 TEST"`, `"5,086.30 TEST"`. */
function principalCoins(units: bigint, asset: Asset): string {
  return `${formatPrincipalUnits(units, asset.decimals)} ${asset.symbol}`
}

/**
 * The loan line, "5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days.", with the APR and the term
 * each once it can be counted, and the collateral as `fmt` writes it ("8,500,000 tLsats" in sats).
 */
function loanLine(
  terms: CardTerms,
  aprBps: bigint | undefined,
  termDays: number | undefined,
  pair: TermsPair,
  fmt: AmountFormat,
): string {
  const principal = principalCoins(terms.principal, pair.principal)
  const against = `${principal} against ${fmt.collateral(terms.collateral)}`
  const at = aprBps === undefined ? '' : `, at ${formatAprBps(Number(aprBps))}`
  const term = termDays === undefined ? '' : `${at === '' ? ',' : ''} for ${formatDays(termDays)}`
  return `${against}${at}${term}.`
}

/**
 * When a loan is due, as Repay's header says it without the date (`dueWords`): neutral while its
 * term runs, a warning from the expiry block on.
 */
function duePill(blocksLeft: number): PillView {
  return { tone: blocksLeft > 0 ? 'neutral' : 'warning', text: dueWords(blocksLeft) }
}

/**
 * Whether the term is over, `blocksLeft` from its expiry (null while the tip is unknown): from the
 * expiry block on, as the repay form refuses an installment (`borrowerTermEnded`). The liquidation
 * is locked to the expiry height, so the next block can hold it, though the lender's console
 * offers it a block later (`isPastExpiry`).
 */
function termOver(blocksLeft: number | null): blocksLeft is number {
  return blocksLeft !== null && blocksLeft <= 0
}

/**
 * What an overdue loan's card says (battle-test F13): "Overdue: Acme Capital can take the
 * collateral now.", "the lender" without a name. That the lender can, not that it will (spec 5.5).
 */
function overdueLine(name: string | undefined): CardLine {
  const after = ' can take the collateral now.'
  return name === undefined ? `Overdue: the lender${after}` : { before: 'Overdue: ', name, after }
}

function titleOf(status: BorrowerStatus, name: string | undefined): CardTitle {
  const kind = status.kind === 'waiting' || status.kind === 'accepted' ? status.kind : 'named'
  return name === undefined ? { kind } : { kind, name }
}

/** What an active loan owes and repaid, once read with a known remainder. */
function owedOf(
  loan: LoanFigures | undefined,
  repayment: bigint,
  asset: Asset,
): LoanCardView['owed'] {
  if (loan?.remaining === undefined) return undefined
  return {
    owed: `${principalCoins(loan.remaining, asset)} still owed`,
    repaid: `${formatPrincipalUnits(loan.paid, asset.decimals)} of ${principalCoins(repayment, asset)} repaid`,
    ratio: repayment > 0n ? Number(loan.paid) / Number(repayment) : 0,
  }
}

/** The card's pill and lines by status, with `terms` its open terms. */
function stateOf(
  status: BorrowerStatus,
  source: LoanCardSource,
  terms: CardTerms | undefined,
  pair: TermsPair,
  fmt: AmountFormat,
): Pick<LoanCardView, 'pill' | 'lines'> {
  const { tipHeight, createdAt, nowMs, timeZone, name } = source
  const tipKnown = tipHeight > 0
  const cameBack = terms && `Your ${fmt.collateral(terms.collateral)} came back to you.`
  switch (status.kind) {
    case 'waiting':
      return {
        lines:
          tipKnown && createdAt !== undefined
            ? [`Sent ${formatBlockSpan(tipHeight - createdAt)} ago`]
            : [],
      }
    case 'notAccepted':
      return { pill: { tone: 'warning', text: 'Not accepted in time' }, lines: [] }
    case 'accepted': {
      const ready: PillView = { tone: 'good', text: 'Ready to receive' }
      if (terms === undefined) return { pill: ready, lines: [] }
      const locked =
        `Your ${principalCoins(terms.principal, pair.principal)} is locked for you in the loan. ` +
        'Receive it to move it to your wallet.'
      // The term runs from the creation, not from the acceptance. Once it is over, the principal
      // is still to receive, but the collateral can be taken: the pill says so first.
      const blocksLeft = tipKnown ? terms.expiry - tipHeight : null
      if (termOver(blocksLeft)) {
        return { pill: duePill(blocksLeft), lines: [locked, overdueLine(name)] }
      }
      const by =
        blocksLeft === null
          ? `block ${formatHeight(terms.expiry)}`
          : termEnd(blocksLeft, nowMs, timeZone)
      return {
        pill: ready,
        lines: [locked, `Repay ${principalCoins(terms.repayment, pair.principal)} by ${by}.`],
      }
    }
    case 'active': {
      // No pill while the tip is unknown: nothing is said due.
      const pill = status.blocksLeft === null ? undefined : duePill(status.blocksLeft)
      return {
        ...(pill === undefined ? {} : { pill }),
        lines: [
          ...(termOver(status.blocksLeft) ? [overdueLine(name)] : []),
          ...(source.loan !== undefined
            ? []
            : source.loanError === undefined
              ? ['Reading what this loan still owes…']
              : [`What this loan still owes could not be read: ${source.loanError}`]),
        ],
      }
    }
    case 'repaid':
      return {
        pill: { tone: 'neutral', text: 'Repaid' },
        lines: terms
          ? [`${principalCoins(terms.repayment, pair.principal)} repaid in full. ${cameBack}`]
          : [],
      }
    case 'cancelled':
      return {
        pill: { tone: 'neutral', text: 'Cancelled' },
        lines: [`You cancelled it.${cameBack ? ` ${cameBack}` : ''}`],
      }
    case 'collateralTaken':
      return {
        pill: { tone: 'warning', text: 'Collateral taken' },
        lines: ['The term ended before the loan was repaid: the lender took the collateral.'],
      }
  }
}

/**
 * A loan's card: its title, its pill (none while nothing is due without a tip), its loan line, what
 * its status says, and for an active loan once read what it still owes, what it repaid and its
 * collateral. An active loan not read yet says so, never that it owes nothing; an item that did not
 * open says why. Every collateral figure is written as `fmt` writes it, in the unit the wallet
 * menu chose.
 */
export function loanCard(source: LoanCardSource, pair: TermsPair, fmt: AmountFormat): LoanCardView {
  const { status, terms, loan, collateral, name, lenderKey, aprBps, termDays } = source
  if (status === null) {
    return {
      title: { kind: 'unopened' },
      lines: source.blockedNote ? [source.blockedNote] : [],
    }
  }
  const active = status.kind === 'active'
  const owed = active && terms ? owedOf(loan, terms.repayment, pair.principal) : undefined
  return {
    title: titleOf(status, name),
    ...(lenderKey === undefined ? {} : { lenderKey }),
    ...stateOf(status, source, terms, pair, fmt),
    ...(terms === undefined ? {} : { loanLine: loanLine(terms, aprBps, termDays, pair, fmt) }),
    ...(owed === undefined ? {} : { owed }),
    ...(active && collateral.kind === 'known'
      ? {
          collateral: [
            { label: 'Collateral released', value: fmt.collateral(collateral.released) },
            { label: 'Still locked', value: fmt.collateral(collateral.left) },
          ],
        }
      : {}),
  }
}

/**
 * A loan as the totals count it: its status, its principal and its full repayment when its terms
 * opened, what it still owes once read, and whether its card offers Receive.
 */
export interface TotalsLoan {
  status: BorrowerStatus
  principal?: bigint
  /** The full repayment: what an accepted loan owes, its term running from its creation. */
  repayment?: bigint
  /** What an active loan still owes, once read. */
  remaining?: bigint
  /** Its card offers Receive (`borrowerView`): its principal is ready to receive. */
  receive: boolean
}

/**
 * An item of the borrower's as the totals count it, with `loan` its figures once read. An opened
 * item counts by `borrowerStatus`, and offers Receive as its card does (`borrowerView`): an
 * accepted loan, or a liquidated one whose principal was never received. A verified item whose
 * terms did not open this sync, and that the chain still shows, may still be this pair's loan: it
 * counts by the status the chain shows, with no amount, so that the totals say "At least" rather
 * than a smaller debt as the whole. An invalid item, one the chain no longer shows and one of
 * other assets are no loan of the pair: null.
 */
export function totalsLoanOf(
  item: PrivateOfferItem,
  tipHeight: number,
  loan: LoanFigures | undefined,
): TotalsLoan | null {
  if (isOpenedOffer(item)) {
    return {
      status: borrowerStatus(item, tipHeight, loan),
      principal: item.terms.principalAmount,
      repayment: item.terms.repaymentAmount,
      remaining: loan?.remaining,
      receive: borrowerView(item, tipHeight, loan).action === 'claimPrincipal',
    }
  }
  const { result, terms, candidate } = item
  if (result !== 'verified' || terms !== null || candidate === null) return null
  switch (candidate.status) {
    case 'pending':
      return { status: { kind: 'waiting' }, receive: false }
    case 'active':
      return unspentUtxo(candidate, 'principal') === undefined
        ? { status: { kind: 'active', blocksLeft: null }, receive: false }
        : { status: { kind: 'accepted' }, receive: true }
    default:
      return null
  }
}

/**
 * What a loan whose term is running still owes: an active loan what it owes once read, an
 * accepted one its full repayment (its term runs from its creation); undefined while unknown.
 */
function owedOfTotals(loan: TotalsLoan): bigint | undefined {
  return loan.status.kind === 'accepted' ? loan.repayment : loan.remaining
}

/**
 * The totals over the loans: what every loan whose term is running still owes (active loans what
 * they owe, accepted ones their full repayment), "At least" while one of them is not read or has
 * no amount (never a smaller debt as the whole); the principal of every loan whose card offers
 * Receive, "At least" while one of them has no amount; the proposals waiting for a lender. Each
 * only when a loan counts in it. No due date: the cards say when each is due.
 */
export function loanTotals(loans: readonly TotalsLoan[], pair: TermsPair): string[] {
  const running = loans.filter(
    loan => loan.status.kind === 'active' || loan.status.kind === 'accepted',
  )
  const ready = loans.filter(loan => loan.receive)
  const waiting = loans.filter(loan => loan.status.kind === 'waiting').length
  const totals: string[] = []
  if (running.length > 0) {
    const owed = running.reduce((sum, loan) => sum + (owedOfTotals(loan) ?? 0n), 0n)
    const unknown = running.some(loan => owedOfTotals(loan) === undefined)
    totals.push(`${unknown ? 'At least ' : ''}${principalCoins(owed, pair.principal)} still owed`)
  }
  if (ready.length > 0) {
    const principal = ready.reduce((sum, loan) => sum + (loan.principal ?? 0n), 0n)
    const unknown = ready.some(loan => loan.principal === undefined)
    totals.push(
      `${unknown ? 'At least ' : ''}${principalCoins(principal, pair.principal)} ready to receive`,
    )
  }
  if (waiting > 0) {
    totals.push(`${waiting} ${waiting === 1 ? 'proposal' : 'proposals'} waiting for a lender`)
  }
  return totals
}

/**
 * `borrowerView` on a card: a repaid or cancelled loan's note ("Your collateral came back to you.")
 * is left out, as the card's line says it with the amount.
 */
export function cardView(
  item: OpenedOfferItem,
  tipHeight: number,
  loan?: LoanFigures,
): OfferView<BorrowerAction> {
  const view = borrowerView(item, tipHeight, loan)
  const closed = item.candidate.status === 'repaid' || item.candidate.status === 'cancelled'
  if (!closed) return view
  return view.action === undefined ? {} : { action: view.action }
}

/**
 * A card's action: Repay, or a saved payment's "Broadcast again", links to the loan's Repay page,
 * which finds the saved payment itself; Cancel and Receive open their dialogs, with the saved
 * transaction they broadcast again; Discard drops a saved transaction that can no longer be sent.
 */
export type CardAction =
  | { kind: 'repay'; label: string; variant: ActionVariant }
  | {
      kind: 'open'
      action: Exclude<BorrowerAction, 'repay'>
      item: OpenedOfferItem
      unsentTx?: PrivateTxRecord
      label: string
      variant: ActionVariant
    }
  | { kind: 'discard'; txid: string; label: string; variant: ActionVariant }

/** A card's action and the note beside it, from `offerActionState` with `cardView`. */
export interface CardFooter {
  action: CardAction | null
  /** Left out when it says the card's own line: `blocked`, an unopened item's `blockedNote`. */
  note: ReactNode
  /** A transaction of this browser for the loan waits for its confirmation. */
  isProcessing: boolean
}

export function cardFooter(
  { button, note, isProcessing }: OfferActionState<BorrowerAction>,
  blocked: string | null,
): CardFooter {
  const shownNote = blocked !== null && note === blocked ? null : note
  if (button === null) return { action: null, note: shownNote, isProcessing }
  const { label, variant } = button
  if (button.kind === 'discard') {
    return {
      action: { kind: 'discard', txid: button.record.txid, label, variant },
      note: shownNote,
      isProcessing,
    }
  }
  const { action, item, unsentTx } = button
  return {
    action:
      action === 'repay'
        ? { kind: 'repay', label, variant }
        : {
            kind: 'open',
            action,
            item,
            ...(unsentTx === undefined ? {} : { unsentTx }),
            label,
            variant,
          },
    note: shownNote,
    isProcessing,
  }
}

/** A proposal this browser made that the scan has not listed yet, as its card says it. */
export interface NewProposalCardView {
  /** Not sent, Sending or Sent. */
  pill: PillView
  note: string
  /** "Broadcast again" while it can still count its days, "Discard" once it cannot. */
  action: 'broadcast' | 'discard' | null
  isProcessing: boolean
}

/**
 * A new proposal's card: one signed but not sent gets "Broadcast again" while it can still count
 * the days chosen (`creationSendable`), only "Discard" once it cannot, and nothing while the tip is
 * not known; one sent waits for its confirmation, then for the wallet to list it.
 */
export function newProposalCard(
  { state, record }: OfferTxState<'private_create_offer'>,
  tipHeight: number,
): NewProposalCardView {
  if (state === 'unsent') {
    const sendable = creationSendable(record.creationTerm, tipHeight)
    const unsent = 'It was signed but not sent.'
    const why = sendable === 'unknown' ? TIP_UNKNOWN_NOTE : creationExpiredNote(record.creationTerm)
    return {
      pill: { tone: 'warning', text: 'Not sent' },
      note: sendable === 'yes' ? unsent : `${unsent} ${why}`,
      action: sendable === 'yes' ? 'broadcast' : sendable === 'expired' ? 'discard' : null,
      isProcessing: false,
    }
  }
  const confirmed = record.confirmationStatus !== 'processing'
  return confirmed
    ? {
        pill: { tone: 'neutral', text: 'Sent' },
        note: 'It is confirmed, and shows here with its lender once your wallet lists it.',
        action: null,
        isProcessing: false,
      }
    : {
        pill: { tone: 'neutral', text: 'Sending' },
        note: 'It waits for its confirmation.',
        action: null,
        isProcessing: true,
      }
}
