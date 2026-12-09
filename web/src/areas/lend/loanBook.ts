// The loan book's rules (spec 6.2): which filters a loan falls in, how urgent it is, its status and
// its action in words, and its row as text. Pure, so tests import it: it takes only types from the
// hooks and the offer view.
import type { ReactNode } from 'react'

import type { CollateralLeft } from '@/privateLending/collateralFigures'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import {
  claimableInstallments,
  displayStatus,
  isPastExpiry,
  LENDER_ACTION_LABELS,
  type LenderAction,
  lenderView,
  type OfferActions,
  type OfferActionState,
  type OfferView,
  type OpenedOfferItem,
} from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { formatBlockSpan, formatHeight, MISSING_FIGURE } from '@/utils/format'

import type { AmountFormat } from '../amountFormat'
import type { ActionVariant, PillView } from '../viewTypes'
import { DUE_SOON_BLOCKS, type FinalClaim, finalClaim, type LoanBookFigures } from './bookSummary'

/** The loan book's filters, in the order the page shows them. */
export const LOAN_FILTERS = ['attention', 'active', 'closed', 'all'] as const

export type LoanFilter = (typeof LOAN_FILTERS)[number]

/** The filter `?show=` names, or undefined for anything else. */
export function parseLoanFilter(value: string | null): LoanFilter | undefined {
  return (LOAN_FILTERS as readonly (string | null)[]).includes(value)
    ? (value as LoanFilter)
    : undefined
}

/** Whether the lender reads an amount to claim of the loan, or an installment it cannot open. */
function hasClaimable(figures: LoanBookFigures | null): boolean {
  return figures !== null && (figures.claimable > 0n || figures.unknownClaimable > 0)
}

/**
 * Whether an active loan is due within seven days of the tip, or overdue: never while the tip is
 * unknown (0).
 */
function dueSoon(item: OpenedOfferItem, tipHeight: number): boolean {
  return tipHeight > 0 && item.terms.loanExpirationTime - tipHeight <= DUE_SOON_BLOCKS
}

/**
 * What a loan's row shows besides the indexer's view and its figures, as the container reads it:
 * each needs the lender, whatever the loan's status.
 */
export interface LoanFlags {
  /**
   * A transaction of this lender's for the loan is saved in this browser and was not broadcast
   * (`offerTxState`'s `unsent`): the row offers "Broadcast again".
   */
  unsent?: boolean
  /** The loan's read failed: the row says why, in place of its figures. */
  readFailed?: boolean
}

/**
 * The filters a loan of the book falls in, besides All, with `figures` its row's
 * (`loanBookFigures`), or null until it is read, and `flags` what else its row shows:
 * - Active: the loan is active; Closed: repaid, claimed or liquidated. They never overlap.
 * - Needs attention: an active loan overdue, due within 7 days or with something to claim; a
 *   repaid loan until its repayment is claimed, which needs no read; and any loan with a
 *   transaction of the lender's unsent, or whose read failed.
 */
export function loanFilters(
  item: OpenedOfferItem,
  tipHeight: number,
  figures: LoanBookFigures | null,
  { unsent = false, readFailed = false }: LoanFlags = {},
): Set<Exclude<LoanFilter, 'all'>> {
  const flagged = unsent || readFailed
  switch (displayStatus(item.candidate)) {
    case 'active':
      return flagged || dueSoon(item, tipHeight) || hasClaimable(figures)
        ? new Set(['attention', 'active'])
        : new Set(['active'])
    case 'repaid':
      return new Set(['closed', 'attention'])
    case 'claimed':
    case 'liquidated':
      return flagged ? new Set(['closed', 'attention']) : new Set(['closed'])
    default:
      return new Set()
  }
}

/** Each filter's count of `items`, with `figuresOf` each loan's row figures and `flagsOf` its flags. */
export function loanCounts(
  items: readonly OpenedOfferItem[],
  tipHeight: number,
  figuresOf: (item: OpenedOfferItem) => LoanBookFigures | null,
  flagsOf: (item: OpenedOfferItem) => LoanFlags,
): Record<LoanFilter, number> {
  const counts: Record<LoanFilter, number> = { attention: 0, active: 0, closed: 0, all: 0 }
  for (const item of items) {
    counts.all++
    for (const filter of loanFilters(item, tipHeight, figuresOf(item), flagsOf(item))) {
      counts[filter]++
    }
  }
  return counts
}

/** The book opens on Needs attention, or on All when nothing needs attention. */
export function defaultLoanFilter(counts: Record<LoanFilter, number>): LoanFilter {
  return counts.attention > 0 ? 'attention' : 'all'
}

/** The urgency bands, each wider than any block height. */
const BAND = 2 ** 32

/**
 * How urgent a loan is, lower first: a transaction of the lender's unsent, the lender's own action
 * half done; then overdue; then something to claim, or a read that failed, which may hide one;
 * then the other active loans, then the closed ones. By expiry within each, so the longest overdue
 * and the soonest due lead. Every loan that needs attention comes before every other.
 */
export function loanUrgency(
  item: OpenedOfferItem,
  tipHeight: number,
  figures: LoanBookFigures | null,
  { unsent = false, readFailed = false }: LoanFlags = {},
): number {
  const status = displayStatus(item.candidate)
  const band = (() => {
    if (unsent) return 0
    if (status === 'active' && isPastExpiry(item.terms, tipHeight)) return 1
    if (status === 'repaid' || (status === 'active' && hasClaimable(figures)) || readFailed) {
      return 2
    }
    return status === 'active' ? 3 : 4
  })()
  return band * BAND + item.terms.loanExpirationTime
}

/** The loans of `items` in `filter`, the most urgent first (`loanUrgency`). */
export function shownLoans(
  items: readonly OpenedOfferItem[],
  filter: LoanFilter,
  tipHeight: number,
  figuresOf: (item: OpenedOfferItem) => LoanBookFigures | null,
  flagsOf: (item: OpenedOfferItem) => LoanFlags,
): OpenedOfferItem[] {
  return items
    .map(item => ({ item, figures: figuresOf(item), flags: flagsOf(item) }))
    .filter(
      ({ item, figures, flags }) =>
        filter === 'all' || loanFilters(item, tipHeight, figures, flags).has(filter),
    )
    .map(({ item, figures, flags }) => ({
      item,
      urgency: loanUrgency(item, tipHeight, figures, flags),
    }))
    .sort((a, b) => a.urgency - b.urgency)
    .map(({ item }) => item)
}

/**
 * A loan's status as its pill says it: when an active loan is due, in warning within 7 days and
 * past it, or how a closed loan ended.
 */
export function loanStatus(item: OpenedOfferItem, tipHeight: number): PillView {
  const expiry = item.terms.loanExpirationTime
  switch (displayStatus(item.candidate)) {
    case 'active': {
      if (!(tipHeight > 0)) return { tone: 'neutral', text: `Due at block ${formatHeight(expiry)}` }
      const blocksLeft = expiry - tipHeight
      if (blocksLeft < 0) {
        return { tone: 'warning', text: `Overdue by ${formatBlockSpan(-blocksLeft)}` }
      }
      if (blocksLeft === 0) return { tone: 'warning', text: 'Due this block' }
      return {
        tone: blocksLeft <= DUE_SOON_BLOCKS ? 'warning' : 'neutral',
        text: `Due in ${formatBlockSpan(blocksLeft)}`,
      }
    }
    case 'repaid':
      return { tone: 'neutral', text: 'Repaid' }
    case 'claimed':
      return { tone: 'neutral', text: 'Claimed' }
    case 'liquidated':
      return { tone: 'neutral', text: 'Liquidated' }
    case 'pending':
      return { tone: 'neutral', text: 'Pending' }
    case 'cancelled':
      return { tone: 'neutral', text: 'Cancelled' }
  }
}

/**
 * The name of an installment claim, by the amount it takes: "Claim 4,000 USDt" on the row's
 * button, the dialog's title, its confirm button and its result (spec 5.6); "Claim" while no amount
 * is known.
 */
export function claimLabel(total: bigint, fmt: AmountFormat): string {
  return total > 0n ? `Claim ${fmt.principal(total)}` : 'Claim'
}

/**
 * The name of the final claim, by what it pays (`finalClaim`), as an installment claim is named
 * (`claimLabel`): "Claim 1.002 TEST" on the row's button, the dialog's title, its confirm button
 * and its result. "Claim repayment" while the amount is unknown, or when nothing is left to sweep,
 * which the build refuses.
 */
export function repaymentClaimLabel(claim: FinalClaim, fmt: AmountFormat): string {
  return claim.kind === 'known' && claim.amount > 0n
    ? claimLabel(claim.amount, fmt)
    : LENDER_ACTION_LABELS.claimRepayment
}

/**
 * What the final claim pays, as its dialog's "You claim now" says it before it is signed: the
 * amount, with the installments claimed before that it leaves out; while an installment's amount
 * is not read, what the amount is.
 */
export function finalClaimFigure(
  claim: FinalClaim,
  fmt: AmountFormat,
): { value: string; note?: string } {
  switch (claim.kind) {
    case 'known':
      return claim.claimed > 0n
        ? {
            value: fmt.principal(claim.amount),
            note: `The repayment less the ${fmt.principal(claim.claimed)} of installments you claimed.`,
          }
        : { value: fmt.principal(claim.amount) }
    case 'unread':
      return { value: 'reading the loan…' }
    case 'unknown':
      return {
        value: 'The repayment less the installments you claimed',
        note: 'The installments you claimed could not be read.',
      }
  }
}

/**
 * What an installment claim of `item` takes, with `loan` its figures: the installments listed
 * unspent that open (`claimableInstallments`), which `ClaimInstallmentsModal` claims.
 */
export function claimTotal(item: OpenedOfferItem, loan: LoanFigures | undefined): bigint {
  return claimableInstallments(item.candidate, loan).reduce((sum, { amount }) => sum + amount, 0n)
}

type LoanTxKind =
  | 'private_claim_installments'
  | 'private_claim_repayment'
  | 'private_liquidate_offer'

/**
 * The loan book's actions, with `loans` the figures read by creation txid: the claims named by
 * their amounts (`claimLabel`, `repaymentClaimLabel`), and Liquidate in the warning outline.
 */
export function loanActions(
  loans: ReadonlyMap<string, LoanFigures>,
  fmt: AmountFormat,
): OfferActions<LenderAction, LoanTxKind> {
  return {
    labels: LENDER_ACTION_LABELS,
    labelOf: (action, item) => {
      switch (action) {
        case 'claimInstallments':
          return claimLabel(claimTotal(item, loans.get(item.txid)), fmt)
        case 'claimRepayment':
          return repaymentClaimLabel(finalClaim(item, loans.get(item.txid)), fmt)
        default:
          return LENDER_ACTION_LABELS[action]
      }
    },
    danger: 'liquidate',
    dangerVariant: 'danger',
    actionOfKind: {
      private_claim_installments: 'claimInstallments',
      private_claim_repayment: 'claimRepayment',
      private_liquidate_offer: 'liquidate',
    },
  }
}

/**
 * `lenderView` as the loan book shows it: the action only. Its notes restate what the row's status
 * and figures say ("The loan has expired unpaid."); the notes of this browser's own transactions,
 * which `offerActionState` adds, stay.
 */
export function loanView(
  item: OpenedOfferItem,
  tipHeight: number,
  loan: LoanFigures | undefined,
): OfferView<LenderAction> {
  const { action } = lenderView(item, tipHeight, loan)
  return action === undefined ? {} : { action }
}

/** `AmountFormat` with bare numbers, for a line under a figure that names the unit. */
export interface LoanFormat extends AmountFormat {
  /** Principal base units without the symbol, such as `"2,019.73"`. */
  principalNumber(units: bigint): string
  /** Collateral base units in the chosen denomination without the unit, such as `"0.0198"`. */
  collateralNumber(units: bigint): string
}

/** A figure over its muted companion line, whose unit is the figure's. */
export interface StackedFigure {
  value: string
  under?: string
  /** What the companion line means, on hover. */
  underTitle?: string
  /** The companion line changes by itself: the lender's search for the collateral runs. */
  live?: boolean
}

/**
 * A row's action: a dialog's (`open`), with the saved transaction it broadcasts again; or Discard,
 * which drops a saved transaction that can no longer be sent.
 */
export type LoanAction =
  | {
      kind: 'open'
      action: LenderAction
      unsentTx?: PrivateTxRecord
      label: string
      variant: ActionVariant
    }
  | { kind: 'discard'; txid: string; label: string; variant: ActionVariant }

/** A row of the loan book, as text. */
export interface LoanRowView {
  /** The offer's creation txid. */
  id: string
  borrower: { keyText: string; name?: string }
  /** The principal, over "repay <repayment>". */
  lent: StackedFigure
  /** What the borrower repaid, over what it still owes or how it ended. */
  repaid: StackedFigure
  /** What the loan still holds, over what installments released. */
  collateral: StackedFigure
  /** What the lender can claim now, and whether an installment's amount is unknown; null: none. */
  claimable: { amount: string | null; unknown: boolean } | null
  status: PillView & { title?: string }
  /** Why the loan's figures are missing: its read failed. */
  readError?: string
  action: LoanAction | null
  /** How many private messages the loan has: "Messages (n)" beside the action. */
  messages: number
  /** What this browser's transaction for the loan waits for, or why it has no action. */
  note: ReactNode
}

/** A loan as the container reads it. */
export interface LoanRowSource {
  item: OpenedOfferItem
  /** The borrower key's verified directory name, if it has one. */
  borrowerName: string | undefined
  /** `loanBookFigures`: null until the loan is read. */
  figures: LoanBookFigures | null
  /** `useCollateralLeft`, searched while the loan is active. */
  collateral: CollateralLeft
  /** Why the loan could not be read, in words. */
  loanError?: string
  messages: number
  /** `offerActionState` with `loanActions` and `loanView`. */
  state: OfferActionState<LenderAction>
}

export interface LoanRowContext {
  /** The chain tip, or 0 while unknown. */
  tipHeight: number
  fmt: LoanFormat
}

function repaidFigure(figures: LoanBookFigures | null, fmt: LoanFormat): StackedFigure {
  if (figures === null) return { value: MISSING_FIGURE }
  const value = fmt.principal(figures.repaid)
  const { remaining } = figures
  if (remaining === null) return { value, under: 'collateral taken' }
  if (!remaining.exact) {
    return {
      value,
      under: `at most ${fmt.principalNumber(remaining.amount)} owed`,
      underTitle: 'An installment does not open with your key: its amount is unknown.',
    }
  }
  if (remaining.amount === 0n) return { value, under: 'repaid in full' }
  return { value, under: `owes ${fmt.principalNumber(remaining.amount)}` }
}

/**
 * What the loan still holds (`c_k`), over what installments gave back to the borrower. A repaid
 * loan gave it all back; a liquidated one holds nothing, the lender took the rest.
 */
function collateralFigure(
  item: OpenedOfferItem,
  collateral: CollateralLeft,
  fmt: LoanFormat,
): StackedFigure {
  const released = (units: bigint) =>
    units === 0n ? 'none released' : `${fmt.collateralNumber(units)} released`
  switch (displayStatus(item.candidate)) {
    case 'repaid':
    case 'claimed':
      return { value: fmt.collateral(0n), under: released(item.terms.collateralAmount) }
    case 'liquidated':
      return collateral.kind === 'known'
        ? { value: fmt.collateral(0n), under: released(collateral.released) }
        : { value: fmt.collateral(0n) }
    default:
      break
  }
  switch (collateral.kind) {
    case 'known':
      return { value: fmt.collateral(collateral.left), under: released(collateral.released) }
    case 'computing':
      return {
        value: MISSING_FIGURE,
        under: 'computing…',
        underTitle:
          'An installment does not open with your key: the app is searching for the collateral ' +
          'left. This takes a few seconds.',
        live: true,
      }
    case 'unknown':
      return {
        value: MISSING_FIGURE,
        under: 'left unknown',
        underTitle: 'The collateral left could not be found.',
      }
    case 'unread':
      return { value: MISSING_FIGURE }
  }
}

function claimableFigure(
  figures: LoanBookFigures | null,
  fmt: LoanFormat,
): LoanRowView['claimable'] {
  if (!hasClaimable(figures) || figures === null) return null
  const { claimable, unknownClaimable } = figures
  return {
    amount: claimable === 0n ? null : fmt.principal(claimable),
    unknown: unknownClaimable > 0,
  }
}

function loanAction({ button }: OfferActionState<LenderAction>): LoanAction | null {
  if (button === null) return null
  if (button.kind === 'discard') {
    return {
      kind: 'discard',
      txid: button.record.txid,
      label: button.label,
      variant: button.variant,
    }
  }
  return {
    kind: 'open',
    action: button.action,
    ...(button.unsentTx === undefined ? {} : { unsentTx: button.unsentTx }),
    label: button.label,
    variant: button.variant,
  }
}

/** A loan's row of the book. */
export function loanRow(
  { item, borrowerName, figures, collateral, loanError, messages, state }: LoanRowSource,
  { tipHeight, fmt }: LoanRowContext,
): LoanRowView {
  const { terms } = item
  return {
    id: item.txid,
    borrower: {
      keyText: terms.borrowerKeyText,
      ...(borrowerName === undefined ? {} : { name: borrowerName }),
    },
    lent: {
      value: fmt.principal(terms.principalAmount),
      under: `repay ${fmt.principalNumber(terms.repaymentAmount)}`,
    },
    repaid: repaidFigure(figures, fmt),
    collateral: collateralFigure(item, collateral, fmt),
    claimable: claimableFigure(figures, fmt),
    status: {
      ...loanStatus(item, tipHeight),
      title: `Expires at block ${formatHeight(terms.loanExpirationTime)}`,
    },
    ...(loanError === undefined ? {} : { readError: `The loan could not be read: ${loanError}` }),
    action: loanAction(state),
    messages,
    note: state.note,
  }
}
