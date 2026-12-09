import { describe, expect, it } from 'vitest'

import type { PrivateCandidateDetails } from '@/api/indexer/private'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import { BLOCKS_PER_DAY } from '@/privateLending/lenderTerms'
import type { LenderAction, OfferActionState, OpenedOfferItem } from '@/privateLending/offerView'
import { formatCollateralUnits, formatPrincipalUnits } from '@/utils/format'

import { finalClaim, type LoanBookFigures } from './bookSummary'
import {
  claimLabel,
  defaultLoanFilter,
  finalClaimFigure,
  loanActions,
  loanCounts,
  loanFilters,
  type LoanFlags,
  type LoanFormat,
  loanRow,
  type LoanRowSource,
  loanStatus,
  loanUrgency,
  parseLoanFilter,
  repaymentClaimLabel,
  shownLoans,
} from './loanBook'
import { item, TIP } from './testItems'

const DAY = BLOCKS_PER_DAY

/** Three decimals, so that 4,000,000 base units read "4,000 TEST". */
const fmt: LoanFormat = {
  principal: units => `${formatPrincipalUnits(units, 3)} TEST`,
  collateral: units => `${formatCollateralUnits(units, 8)} tL-BTC`,
  principalNumber: units => formatPrincipalUnits(units, 3),
  collateralNumber: units => formatCollateralUnits(units, 8),
}

const AMOUNTS = { principal: 3_000_000n, collateral: 6_000_000n }

/** A loan's row figures: nothing claimable unless asked. */
function figures(over: Partial<LoanBookFigures> = {}): LoanBookFigures {
  return {
    repaid: 0n,
    remaining: { amount: 3_000_001n, exact: true },
    claimable: 0n,
    unknownClaimable: 0,
    ...over,
  }
}

const active = (blocksLeft: number) => item('active', blocksLeft, AMOUNTS)

/** No loan has a transaction of yours unsent, nor a read that failed. */
const noFlags = (): LoanFlags => ({})

describe('the loan book’s filters', () => {
  it('puts overdue, due within 7 days and claimable loans in Needs attention', () => {
    expect(loanFilters(active(-10), TIP, figures())).toEqual(new Set(['attention', 'active']))
    expect(loanFilters(active(3 * DAY), TIP, figures())).toEqual(new Set(['attention', 'active']))
    expect(loanFilters(active(7 * DAY), TIP, figures()).has('attention')).toBe(true)
    // due this very block: as urgent as due soon
    expect(loanFilters(active(0), TIP, figures()).has('attention')).toBe(true)
    expect(loanFilters(active(30 * DAY), TIP, figures())).toEqual(new Set(['active']))
    expect(loanFilters(active(30 * DAY), TIP, null)).toEqual(new Set(['active']))
    expect(loanFilters(active(30 * DAY), TIP, figures({ claimable: 4_000_000n }))).toEqual(
      new Set(['attention', 'active']),
    )
    expect(
      loanFilters(active(30 * DAY), TIP, figures({ claimable: 0n, unknownClaimable: 1 })),
    ).toEqual(new Set(['attention', 'active']))
  })

  it('counts a repaid loan as closed, and as needing attention until it is claimed', () => {
    const repaid = item('repaid', -DAY, AMOUNTS)
    expect(loanFilters(repaid, TIP, figures({ claimable: 3_000_001n }))).toEqual(
      new Set(['closed', 'attention']),
    )
    // Claim repayment needs no read: the loan waits for it before its figures arrive
    expect(loanFilters(repaid, TIP, null)).toEqual(new Set(['closed', 'attention']))
    const claimed = item('repaid', -DAY, AMOUNTS, true)
    expect(loanFilters(claimed, TIP, figures())).toEqual(new Set(['closed']))
    const liquidated = item('liquidated', -DAY, AMOUNTS)
    expect(loanFilters(liquidated, TIP, figures({ remaining: null }))).toEqual(new Set(['closed']))
    // Active and closed never overlap, so they add up to All.
    const book = [active(-10), active(30 * DAY), repaid, claimed, liquidated]
    const counts = loanCounts(book, TIP, () => figures(), noFlags)
    expect(counts).toEqual({ attention: 2, active: 2, closed: 3, all: 5 })
    expect(counts.active + counts.closed).toBe(counts.all)
  })

  it('neither dues nor overdues anything while the tip is unknown', () => {
    expect(loanFilters(active(-10), 0, figures())).toEqual(new Set(['active']))
    expect(loanFilters(active(3 * DAY), 0, figures())).toEqual(new Set(['active']))
    expect(loanFilters(active(-10), 0, figures({ claimable: 1n }))).toEqual(
      new Set(['attention', 'active']),
    )
  })

  it('reads the filter from the address, and nothing else', () => {
    expect(parseLoanFilter('attention')).toBe('attention')
    expect(parseLoanFilter('closed')).toBe('closed')
    expect(parseLoanFilter('everything')).toBeUndefined()
    expect(parseLoanFilter(null)).toBeUndefined()
  })

  it('opens on Needs attention, or on All when nothing needs attention', () => {
    expect(defaultLoanFilter({ attention: 5, active: 12, closed: 2, all: 14 })).toBe('attention')
    expect(defaultLoanFilter({ attention: 0, active: 12, closed: 2, all: 14 })).toBe('all')
  })

  it('puts a loan with a transaction of yours unsent, or whose read failed, in Needs attention', () => {
    const later = active(30 * DAY)
    expect(loanFilters(later, TIP, figures(), { unsent: true })).toEqual(
      new Set(['attention', 'active']),
    )
    expect(loanFilters(later, TIP, null, { readFailed: true })).toEqual(
      new Set(['attention', 'active']),
    )
    // A closed loan too: its row offers "Broadcast again", or says why it could not be read.
    const claimed = item('repaid', -DAY, AMOUNTS, true)
    expect(loanFilters(claimed, TIP, null, { readFailed: true })).toEqual(
      new Set(['closed', 'attention']),
    )
    const liquidated = item('liquidated', -DAY, AMOUNTS)
    expect(loanFilters(liquidated, TIP, figures({ remaining: null }), { unsent: true })).toEqual(
      new Set(['closed', 'attention']),
    )
    // Neither: today's rules alone.
    expect(loanFilters(later, TIP, figures(), {})).toEqual(new Set(['active']))
    expect(loanFilters(claimed, TIP, figures(), {})).toEqual(new Set(['closed']))
  })

  it('opens on Needs attention for a transaction of yours unsent, or a read that failed, alone', () => {
    const later = active(30 * DAY)
    const claimed = item('repaid', -DAY, AMOUNTS, true)
    const book = [later, claimed]
    expect(defaultLoanFilter(loanCounts(book, TIP, () => figures(), noFlags))).toBe('all')

    const unsent = (loan: OpenedOfferItem): LoanFlags => (loan === later ? { unsent: true } : {})
    const unsentCounts = loanCounts(book, TIP, () => figures(), unsent)
    expect(unsentCounts).toEqual({ attention: 1, active: 1, closed: 1, all: 2 })
    expect(defaultLoanFilter(unsentCounts)).toBe('attention')
    expect(shownLoans(book, 'attention', TIP, () => figures(), unsent)).toEqual([later])

    const failed = (loan: OpenedOfferItem): LoanFlags =>
      loan === claimed ? { readFailed: true } : {}
    const figuresOf = (loan: OpenedOfferItem) => (loan === claimed ? null : figures())
    const failedCounts = loanCounts(book, TIP, figuresOf, failed)
    expect(failedCounts).toEqual({ attention: 1, active: 1, closed: 1, all: 2 })
    expect(defaultLoanFilter(failedCounts)).toBe('attention')
    expect(shownLoans(book, 'attention', TIP, figuresOf, failed)).toEqual([claimed])
  })

  it('keeps them in Needs attention, the default, while another loan needs attention', () => {
    const overdue = active(-DAY)
    const later = active(30 * DAY)
    const claimed = item('repaid', -DAY, AMOUNTS, true)
    const book = [overdue, later, claimed]
    const flagsOf = (loan: OpenedOfferItem): LoanFlags =>
      loan === later ? { unsent: true } : loan === claimed ? { readFailed: true } : {}
    const figuresOf = (loan: OpenedOfferItem) => (loan === claimed ? null : figures())
    const counts = loanCounts(book, TIP, figuresOf, flagsOf)
    expect(counts.attention).toBe(3)
    const filter = defaultLoanFilter(counts)
    expect(filter).toBe('attention')
    expect(new Set(shownLoans(book, filter, TIP, figuresOf, flagsOf))).toEqual(new Set(book))
  })
})

describe('the loan book’s order', () => {
  it('sorts overdue first, then claimable, then due soonest', () => {
    const overdue = active(-DAY)
    const longOverdue = active(-3 * DAY)
    const claimable = active(40 * DAY)
    const repaid = item('repaid', 50 * DAY, AMOUNTS)
    const soon = active(5 * DAY)
    const later = active(61 * DAY)
    const liquidated = item('liquidated', -10 * DAY, AMOUNTS)
    const figuresOf = (loan: OpenedOfferItem) =>
      loan === claimable ? figures({ claimable: 4_000_000n }) : figures()
    const book = [later, liquidated, soon, repaid, claimable, overdue, longOverdue]
    expect(shownLoans(book, 'all', TIP, figuresOf, noFlags)).toEqual([
      longOverdue,
      overdue,
      claimable,
      repaid,
      soon,
      later,
      liquidated,
    ])
    expect(loanUrgency(overdue, TIP, figures())).toBeLessThan(
      loanUrgency(claimable, TIP, figures({ claimable: 1n })),
    )
    expect(loanUrgency(claimable, TIP, figures({ claimable: 1n }))).toBeLessThan(
      loanUrgency(soon, TIP, figures()),
    )
    // the filter keeps the order
    expect(shownLoans(book, 'attention', TIP, figuresOf, noFlags)).toEqual([
      longOverdue,
      overdue,
      claimable,
      repaid,
      soon,
    ])
    expect(shownLoans(book, 'closed', TIP, figuresOf, noFlags)).toEqual([repaid, liquidated])
  })

  it('puts your unsent transaction first, and a read that failed with the claimable loans', () => {
    const overdue = active(-DAY)
    const unsent = active(40 * DAY)
    const claimable = active(45 * DAY)
    const unread = item('liquidated', -10 * DAY, AMOUNTS)
    const soon = active(5 * DAY)
    const later = active(61 * DAY)
    const claimed = item('repaid', -2 * DAY, AMOUNTS, true)
    const figuresOf = (loan: OpenedOfferItem) =>
      loan === claimable ? figures({ claimable: 4_000_000n }) : loan === unread ? null : figures()
    const flagsOf = (loan: OpenedOfferItem): LoanFlags =>
      loan === unsent ? { unsent: true } : loan === unread ? { readFailed: true } : {}
    const book = [later, claimed, soon, unread, claimable, overdue, unsent]

    const all = shownLoans(book, 'all', TIP, figuresOf, flagsOf)
    expect(all).toEqual([unsent, overdue, unread, claimable, soon, later, claimed])
    expect(loanUrgency(unsent, TIP, figures(), { unsent: true })).toBeLessThan(
      loanUrgency(overdue, TIP, figures()),
    )
    // Every loan that needs attention leads All, in the same order.
    const attention = shownLoans(book, 'attention', TIP, figuresOf, flagsOf)
    expect(attention).toEqual([unsent, overdue, unread, claimable, soon])
    expect(all.slice(0, attention.length)).toEqual(attention)
  })
})

describe('the loan book’s words', () => {
  it('words each status', () => {
    expect(loanStatus(active(-2 * DAY), TIP)).toEqual({
      tone: 'warning',
      text: 'Overdue by 2 days',
    })
    expect(loanStatus(active(5 * DAY), TIP)).toEqual({ tone: 'warning', text: 'Due in 5 days' })
    expect(loanStatus(active(61 * DAY), TIP)).toEqual({ tone: 'neutral', text: 'Due in 61 days' })
    expect(loanStatus(active(0), TIP)).toEqual({ tone: 'warning', text: 'Due this block' })
    expect(loanStatus(item('repaid', DAY, AMOUNTS), TIP)).toEqual({
      tone: 'neutral',
      text: 'Repaid',
    })
    expect(loanStatus(item('repaid', DAY, AMOUNTS, true), TIP)).toEqual({
      tone: 'neutral',
      text: 'Claimed',
    })
    expect(loanStatus(item('liquidated', -DAY, AMOUNTS), TIP)).toEqual({
      tone: 'neutral',
      text: 'Liquidated',
    })
    const unknownTip = active(-2 * DAY)
    expect(loanStatus(unknownTip, 0)).toEqual({
      tone: 'neutral',
      text: `Due at block #${unknownTip.terms.loanExpirationTime}`,
    })
  })

  it('names the claim by the amount it takes, or "Claim" when no amount is known', () => {
    expect(claimLabel(4_000_000n, fmt)).toBe('Claim 4,000 TEST')
    expect(claimLabel(0n, fmt)).toBe('Claim')
  })

  it('names the row’s claim by the installments that open, and keeps the other names', () => {
    const loan = active(30 * DAY)
    const installment = (vout: number, spent: string | null) => ({
      utxo_type: 'installment',
      txid: 'ab'.repeat(32),
      vout,
      created_at_height: TIP - DAY,
      spent_txid: spent,
      spent_at_height: spent === null ? null : TIP,
    })
    const paid: OpenedOfferItem = {
      ...loan,
      candidate: {
        ...loan.candidate,
        utxos: [installment(2, null), installment(3, null), installment(4, 'cd'.repeat(32))],
      } as unknown as PrivateCandidateDetails,
    }
    const read: LoanFigures = {
      loanOutpoint: `${'ab'.repeat(32)}:0`,
      installments: [
        { outpoint: `${'ab'.repeat(32)}:2`, amount: 1_500_000n },
        { outpoint: `${'ab'.repeat(32)}:3`, amount: 2_500_000n },
        // claimed already: not counted
        { outpoint: `${'ab'.repeat(32)}:4`, amount: 9_000_000n },
      ],
      paid: 13_000_000n,
      remaining: 1n,
    }
    const actions = loanActions(new Map([[paid.txid, read]]), fmt)
    expect(actions.labelOf?.('claimInstallments', paid)).toBe('Claim 4,000 TEST')
    expect(actions.labelOf?.('claimRepayment', paid)).toBe('Claim repayment')
    expect(actions.labelOf?.('liquidate', paid)).toBe('Liquidate')
    expect(actions.dangerVariant).toBe('danger')
  })

  // The battle test's loan: a repayment of 2.002 TEST, 1 TEST of it claimed as an installment.
  it('names the final claim by what it pays: the repayment less the installments claimed', () => {
    const base = item('repaid', -DAY, { principal: 2_000n, collateral: 10_000n })
    const utxo = (type: string, txid: string, vout: number, spent: string | null) => ({
      utxo_type: type,
      txid,
      vout,
      created_at_height: TIP - DAY,
      spent_txid: spent,
      spent_at_height: spent === null ? null : TIP,
    })
    const repaid: OpenedOfferItem = {
      ...base,
      terms: { ...base.terms, repaymentAmount: 2_002n },
      candidate: {
        ...base.candidate,
        utxos: [
          utxo('active_offer', 'ac'.repeat(32), 0, 'a1'.repeat(32)),
          utxo('active_offer', 'a1'.repeat(32), 1, 'c1'.repeat(32)),
          // claimed by "Claim 1 TEST"
          utxo('installment', 'a1'.repeat(32), 2, 'cc'.repeat(32)),
          utxo('repayment', 'c1'.repeat(32), 1, null),
        ],
      } as unknown as PrivateCandidateDetails,
    }
    const read: LoanFigures = {
      loanOutpoint: `${'a1'.repeat(32)}:1`,
      installments: [{ outpoint: `${'a1'.repeat(32)}:2`, amount: 1_000n }],
      paid: 1_000n,
      remaining: 1_002n,
    }
    const claim = finalClaim(repaid, read)
    expect(repaymentClaimLabel(claim, fmt)).toBe('Claim 1.002 TEST')
    expect(finalClaimFigure(claim, fmt)).toEqual({
      value: '1.002 TEST',
      note: 'The repayment less the 1 TEST of installments you claimed.',
    })
    // the row's button, as the dialog's title and its confirm button
    const actions = loanActions(new Map([[repaid.txid, read]]), fmt)
    expect(actions.labelOf?.('claimRepayment', repaid)).toBe('Claim 1.002 TEST')
    // before the loan is read, the 1 TEST claimed is not counted yet
    expect(loanActions(new Map(), fmt).labelOf?.('claimRepayment', repaid)).toBe('Claim repayment')
  })

  it('names the final claim "Claim repayment" while what it pays is unknown, or is nothing', () => {
    expect(repaymentClaimLabel({ kind: 'unread' }, fmt)).toBe('Claim repayment')
    expect(repaymentClaimLabel({ kind: 'unknown' }, fmt)).toBe('Claim repayment')
    // the loan closed with no debt and every installment was claimed: the build refuses it
    expect(repaymentClaimLabel({ kind: 'known', amount: 0n, claimed: 2_002n }, fmt)).toBe(
      'Claim repayment',
    )
    // the whole repayment, when no installment was claimed
    expect(finalClaimFigure({ kind: 'known', amount: 2_002n, claimed: 0n }, fmt)).toEqual({
      value: '2.002 TEST',
    })
    expect(finalClaimFigure({ kind: 'unread' }, fmt)).toEqual({ value: 'reading the loan…' })
    expect(finalClaimFigure({ kind: 'unknown' }, fmt)).toEqual({
      value: 'The repayment less the installments you claimed',
      note: 'The installments you claimed could not be read.',
    })
  })
})

describe('a row of the loan book', () => {
  const state: OfferActionState<LenderAction> = {
    note: undefined,
    isProcessing: false,
    button: null,
  }
  const source = (loan: OpenedOfferItem, over: Partial<LoanRowSource> = {}): LoanRowSource => ({
    item: loan,
    borrowerName: undefined,
    figures: figures(),
    collateral: { kind: 'unread' },
    messages: 0,
    state,
    ...over,
  })

  it('stacks each figure over its companion, whose unit is the figure’s', () => {
    const loan = active(30 * DAY)
    const row = loanRow(
      source(loan, {
        figures: figures({ repaid: 1_000_000n, remaining: { amount: 2_000_001n, exact: true } }),
        collateral: { kind: 'known', left: 4_000_000n, released: 2_000_000n },
      }),
      { tipHeight: TIP, fmt },
    )
    expect(row.lent).toEqual({ value: '3,000 TEST', under: 'repay 3,000.001' })
    expect(row.repaid).toEqual({ value: '1,000 TEST', under: 'owes 2,000.001' })
    expect(row.collateral).toEqual({ value: '0.04 tL-BTC', under: '0.02 released' })
    expect(row.claimable).toBeNull()
    expect(row.status).toEqual({
      tone: 'neutral',
      text: 'Due in 30 days',
      title: `Expires at block #${loan.terms.loanExpirationTime}`,
    })
  })

  it('says what the lender cannot read, and how each loan ended', () => {
    const loan = active(30 * DAY)
    const at = (over: Partial<LoanRowSource>) =>
      loanRow(source(loan, over), { tipHeight: TIP, fmt })
    expect(
      at({ figures: figures({ remaining: { amount: 5_000n, exact: false } }) }).repaid.under,
    ).toBe('at most 5 owed')
    expect(at({ figures: null }).repaid).toEqual({ value: '–' })
    expect(at({ collateral: { kind: 'computing' } }).collateral).toMatchObject({
      value: '–',
      under: 'computing…',
    })
    expect(at({ collateral: { kind: 'unknown' } }).collateral).toMatchObject({
      value: '–',
      under: 'left unknown',
    })
    expect(
      at({ collateral: { kind: 'known', left: 6_000_000n, released: 0n } }).collateral.under,
    ).toBe('none released')
    expect(at({ figures: figures({ claimable: 4_000_000n }) }).claimable).toEqual({
      amount: '4,000 TEST',
      unknown: false,
    })
    expect(at({ figures: figures({ unknownClaimable: 2 }) }).claimable).toEqual({
      amount: null,
      unknown: true,
    })

    const repaid = item('repaid', -DAY, AMOUNTS)
    const closed = loanRow(
      source(repaid, {
        figures: figures({ repaid: 3_000_001n, remaining: { amount: 0n, exact: true } }),
      }),
      { tipHeight: TIP, fmt },
    )
    expect(closed.repaid).toEqual({ value: '3,000.001 TEST', under: 'repaid in full' })
    expect(closed.collateral).toEqual({ value: '0 tL-BTC', under: '0.06 released' })

    const liquidated = loanRow(
      source(item('liquidated', -DAY, AMOUNTS), {
        figures: figures({ repaid: 1_000n, remaining: null }),
        collateral: { kind: 'known', left: 5_000_000n, released: 1_000_000n },
      }),
      { tipHeight: TIP, fmt },
    )
    expect(liquidated.repaid).toEqual({ value: '1 TEST', under: 'collateral taken' })
    expect(liquidated.collateral).toEqual({ value: '0 tL-BTC', under: '0.01 released' })
  })
})
