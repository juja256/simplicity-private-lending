// The words and figures of Repay: the loan so far, what a payment does, the transaction's summary
// rows and when the loan is due. Pure, so tests import it.
import type { AmountFormat } from '@/areas/amountFormat'
import type { FigureView } from '@/areas/viewTypes'
import type { PairAsset } from '@/constants/resolve-network-config'
import { releaseForPayment } from '@/privateLending/collateralFigures'
import { BLOCKS_PER_DAY } from '@/privateLending/lenderTerms'
import { borrowerActions, dueText } from '@/privateLending/offerView'
import type { RepayPlan } from '@/privateLending/repayPlan'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'

import { dateAfterBlocks, formatDay, loanAmounts } from '../proposalForm'

/**
 * A row of the transaction's summary, as the stepper takes it (`TransactionSummaryRow`). Declared
 * here, as the stepper's module would bring the app's components into the tests' program.
 */
export interface SummaryRow {
  label: string
  value: string
}

/**
 * The loan's terms and its state that a payment follows: the offer's collateral (`total`) and full
 * repayment (`repayment`), what the loan still owes (`owed`) and the collateral it holds now
 * (`held`), undefined while it is not read.
 */
interface LoanState {
  owed: bigint
  held?: bigint
  total: bigint
  repayment: bigint
}

/**
 * The loan so far: what its installments paid, what it still owes, and, once its collateral is
 * read, what they released of it and what it still holds.
 */
export function loanSoFar(
  { paid, owed, total, held }: { paid: bigint; owed: bigint; total: bigint; held?: bigint },
  fmt: AmountFormat,
): FigureView[] {
  return [
    { label: 'Paid so far', value: fmt.principal(paid) },
    { label: 'Still owed', value: fmt.principal(owed) },
    ...(held === undefined
      ? []
      : [
          { label: 'Collateral released', value: fmt.collateral(total - held) },
          { label: 'Collateral left', value: fmt.collateral(held) },
        ]),
  ]
}

/**
 * What the payment of `plan` does: an installment releases part of the collateral (by the release
 * rule, `releaseForPayment`), leaves the rest and leaves the debt less what it pays; the full
 * repayment repays what the loan owes and gives back the collateral it holds. A figure that cannot
 * be told is left out, and an amount the plan refuses does nothing.
 */
export function paymentEffect(
  { plan, owed, held, total, repayment }: LoanState & { plan: RepayPlan },
  fmt: AmountFormat,
): FigureView[] {
  switch (plan.kind) {
    case 'refused':
      return []
    case 'full':
      return [
        { label: 'You repay', value: fmt.principal(owed) },
        ...(held === undefined
          ? []
          : [{ label: 'Collateral back to you', value: fmt.collateral(held) }]),
      ]
    case 'installment': {
      const release =
        held === undefined
          ? undefined
          : releaseForPayment({ total, repayment, owed, held }, plan.amount)
      return [
        ...(release === undefined || held === undefined
          ? []
          : [
              { label: 'Collateral released', value: fmt.collateral(release) },
              { label: 'Collateral left after it', value: fmt.collateral(held - release) },
            ]),
        { label: 'Still owed after it', value: fmt.principal(owed - plan.amount) },
      ]
    }
  }
}

/**
 * A saved payment's summary rows, by its kind (`installment`): a saved installment holds no amount
 * the form could state; the full repayment repays what the loan `owed` and gives back what it
 * `held`, each in words while unread.
 */
function savedPaymentRows(
  { installment, owed, held }: { installment: boolean; owed?: bigint; held?: bigint },
  fmt: AmountFormat,
): SummaryRow[] {
  if (installment) return [{ label: 'You pay', value: 'The saved installment' }]
  return [
    { label: 'You repay', value: owed === undefined ? 'What the loan owes' : fmt.principal(owed) },
    {
      label: 'Collateral back to you',
      value: held === undefined ? 'What the loan holds' : fmt.collateral(held),
    },
  ]
}

/** A saved installment's name above its stepper, as its summary row says it. */
const SAVED_INSTALLMENT_EYEBROW = 'Pay the saved installment'

/**
 * A saved payment reached without the loan (the scan failed, or its terms did not open): its name
 * above the stepper and its summary rows, by its kind alone, as no figure of the loan is known.
 */
export function savedPaymentFacts(
  installment: boolean,
  fmt: AmountFormat,
): { eyebrow: string; rows: SummaryRow[] } {
  return {
    eyebrow: installment ? SAVED_INSTALLMENT_EYEBROW : borrowerActions(null).labels.repay,
    rows: savedPaymentRows({ installment }, fmt),
  }
}

/**
 * The transaction's summary rows, as the repay dialog gave them to the stepper. A saved payment
 * (`unsent`) is stated by its kind (`installment`), since it is broadcast as built: a saved
 * installment holds no amount the form could state.
 */
export function repaySummary(
  {
    unsent,
    installment,
    plan,
    owed,
    held,
    total,
    repayment,
  }: Partial<Pick<LoanState, 'owed' | 'held'>> &
    Pick<LoanState, 'total' | 'repayment'> & {
      unsent: boolean
      installment: boolean
      plan?: RepayPlan
    },
  fmt: AmountFormat,
): SummaryRow[] {
  const pays = plan?.kind === 'refused' ? undefined : plan?.amount
  const release =
    held === undefined || owed === undefined || pays === undefined
      ? undefined
      : releaseForPayment({ total, repayment, owed, held }, pays)
  if (unsent) return savedPaymentRows({ installment, owed, held }, fmt)
  if (pays === undefined || owed === undefined) return []
  if (plan?.kind === 'full') {
    return [
      { label: 'You repay', value: fmt.principal(pays) },
      {
        label: 'Collateral back to you',
        value: held === undefined ? 'What the loan holds' : fmt.collateral(held),
      },
    ]
  }
  return [
    { label: 'You pay', value: fmt.principal(pays) },
    { label: 'Still owed after it', value: fmt.principal(owed - pays) },
    ...(release === undefined || held === undefined
      ? []
      : [
          { label: 'Collateral released', value: fmt.collateral(release) },
          { label: 'Collateral left after it', value: fmt.collateral(held - release) },
        ]),
  ]
}

/**
 * The payment's action, named as My loans' link names it (spec 5.6): "Repay 12,795.90 TEST" for the
 * full repayment, "Pay 3,000 TEST" for an installment, and "Repay" while the amount pays nothing.
 * `principal` is the loan's.
 */
export function paymentLabel(
  plan: RepayPlan | undefined,
  principal: bigint,
  asset: Pick<PairAsset, 'decimals' | 'symbol'>,
): string {
  const pays = plan?.kind === 'refused' ? undefined : plan?.amount
  const label = borrowerActions(pays === undefined ? null : loanAmounts(principal, pays, asset))
    .labels.repay
  return plan?.kind === 'installment' ? label.replace(/^Repay/, 'Pay') : label
}

/**
 * The payment's name above its stepper. A saved payment is named by its record, not by the form's
 * plan, which on a cold open is the full repayment: "Pay the saved installment", as its summary
 * row says, or the full repayment of what the loan `owed` ("Repay" while unread). A fresh one is
 * named as its action (`paymentLabel`).
 */
export function paymentEyebrow(
  {
    saved,
    plan,
    owed,
  }: {
    saved: Pick<PrivateTxRecord, 'kind'> | undefined
    plan: RepayPlan | undefined
    owed: bigint | undefined
  },
  principal: bigint,
  asset: Pick<PairAsset, 'decimals' | 'symbol'>,
): string {
  if (saved === undefined) return paymentLabel(plan, principal, asset)
  if (saved.kind === 'private_installment') return SAVED_INSTALLMENT_EYEBROW
  return paymentLabel(
    owed === undefined ? undefined : { kind: 'full', amount: owed },
    principal,
    asset,
  )
}

/**
 * The saved payment the stepper names and states, or undefined while it names the form's plan: the
 * one this panel offers (`unsent`) when it was saved before the panel's run started (a cold open),
 * or the one the panel broadcast again (`sent`), kept once it is no longer unsent. A fresh run
 * (`freshRun`) keeps its own plan's name and rows from start to finish: the record it saves before
 * its broadcast, and broadcasts again if that failed, is its plan's, as built. Display only: whether
 * a broadcast is checked as an installment's is the live record's kind (`repayBroadcast`).
 */
export function shownSavedPayment<R>({
  unsent,
  sent,
  freshRun,
}: {
  unsent: R | undefined
  sent: R | undefined
  freshRun: boolean
}): R | undefined {
  return freshRun ? undefined : (sent ?? unsent)
}

/**
 * When a term `blocksLeft` blocks from its expiry ends, counted from `nowMs`, when the tip was read,
 * at a block a minute (`dateAfterBlocks`): its day, `"14 February 2027"`, and on its last day, with
 * under a day of blocks left, about what time too, `"about 17:00 on 2 December 2026"`, since "by 2
 * December" would read as the whole day left (battle-test F13). In `timeZone`, the browser's when
 * absent.
 */
export function termEnd(blocksLeft: number, nowMs: number, timeZone?: string): string {
  const end = dateAfterBlocks(new Date(nowMs), blocksLeft)
  const day = formatDay(end, timeZone)
  if (blocksLeft >= BLOCKS_PER_DAY) return day
  const time = end.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone })
  return `about ${time} on ${day}`
}

/**
 * When a loan is due, as its pill says it, from the blocks left to its expiry: `"Due in 74 days"`,
 * `"Due in 5 h"`, and from the expiry block on, when the lender can take the collateral,
 * `"Overdue"`, `"Overdue by 53 min"` (`dueText`).
 */
export function dueWords(blocksLeft: number): string {
  const text = dueText(blocksLeft)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * When an active loan is due: `dueWords`, with when its term ends (`termEnd`) while it runs: `"Due
 * in 74 days, by 14 February 2027"`, `"Due in 5 h, by about 17:00 on 2 December 2026"`, `"Overdue
 * by 2 days"`; null while the tip is unknown.
 */
export function dueLine(
  blocksLeft: number | null,
  nowMs: number,
  timeZone?: string,
): string | null {
  if (blocksLeft === null) return null
  const words = dueWords(blocksLeft)
  return blocksLeft > 0 ? `${words}, by ${termEnd(blocksLeft, nowMs, timeZone)}` : words
}
