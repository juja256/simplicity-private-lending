import { describe, expect, it } from 'vitest'

import type { AmountFormat } from '@/areas/amountFormat'
import { releaseForPayment } from '@/privateLending/collateralFigures'
import { unitsToDecimal } from '@/privateLending/lenderTerms'
import { repayPlan } from '@/privateLending/repayPlan'
import { groupDecimalText } from '@/utils/decimalText'

import {
  dueLine,
  loanSoFar,
  paymentEffect,
  paymentEyebrow,
  paymentLabel,
  repaySummary,
  savedPaymentFacts,
  shownSavedPayment,
} from './repayFacts'

const fmt: AmountFormat = {
  principal: units => `${groupDecimalText(unitsToDecimal(units, 3))} TEST`,
  collateral: units => `${groupDecimalText(unitsToDecimal(units, 8))} tL-BTC`,
}

// The canvas's loan: 2,500 of 15,295.9 TEST repaid, against 0.27 tL-BTC.
const total = 27_000_000n
const repayment = 15_295_900n
const owed = 12_795_900n
const paid = 2_500_000n
const held = 22_587_053n

const plan = (amountText: string) =>
  repayPlan({
    remaining: owed,
    amountText,
    decimals: 3,
    symbol: 'TEST',
    tipHeight: 100,
    expiry: 10_000,
    installmentCount: 1,
  })
const installment = plan('3000')
const full = plan('12795.9')

describe('loanSoFar', () => {
  it('lists the loan so far', () => {
    expect(loanSoFar({ paid, owed, total, held }, fmt).map(f => [f.label, f.value])).toEqual([
      ['Paid so far', '2,500 TEST'],
      ['Still owed', '12,795.9 TEST'],
      ['Collateral released', '0.04412947 tL-BTC'],
      ['Collateral left', '0.22587053 tL-BTC'],
    ])
    // The collateral is not read yet.
    expect(loanSoFar({ paid, owed, total }, fmt)).toHaveLength(2)
  })
})

describe('paymentEffect', () => {
  it('says what an installment releases and leaves, and what the full repayment gives back', () => {
    const release = releaseForPayment({ total, repayment, owed, held }, 3_000_000n)!
    expect(release).toBe(5_295_536n)
    expect(paymentEffect({ plan: installment, owed, held, total, repayment }, fmt)).toEqual([
      { label: 'Collateral released', value: fmt.collateral(release) },
      { label: 'Collateral left after it', value: fmt.collateral(held - release) },
      { label: 'Still owed after it', value: '9,795.9 TEST' },
    ])
    expect(full.kind).toBe('full')
    expect(paymentEffect({ plan: full, owed, held, total, repayment }, fmt)).toEqual([
      { label: 'You repay', value: fmt.principal(owed) },
      { label: 'Collateral back to you', value: fmt.collateral(held) },
    ])
  })

  it('leaves out what it cannot say', () => {
    // The collateral not read: only what stays owed.
    expect(paymentEffect({ plan: installment, owed, total, repayment }, fmt)).toEqual([
      { label: 'Still owed after it', value: '9,795.9 TEST' },
    ])
    expect(paymentEffect({ plan: full, owed, total, repayment }, fmt)).toEqual([
      { label: 'You repay', value: fmt.principal(owed) },
    ])
    // An amount the plan refuses pays nothing.
    expect(paymentEffect({ plan: plan('20000'), owed, held, total, repayment }, fmt)).toEqual([])
  })
})

describe('repaySummary', () => {
  it("keeps the stepper's summary rows of the dialog it replaces", () => {
    const release = releaseForPayment({ total, repayment, owed, held }, 3_000_000n)!
    const input = { unsent: false, owed, held, total, repayment }
    expect(repaySummary({ ...input, installment: true, plan: installment }, fmt)).toEqual([
      { label: 'You pay', value: '3,000 TEST' },
      { label: 'Still owed after it', value: '9,795.9 TEST' },
      { label: 'Collateral released', value: fmt.collateral(release) },
      { label: 'Collateral left after it', value: fmt.collateral(held - release) },
    ])
    expect(repaySummary({ ...input, installment: false, plan: full }, fmt)).toEqual([
      { label: 'You repay', value: '12,795.9 TEST' },
      { label: 'Collateral back to you', value: '0.22587053 tL-BTC' },
    ])
    // Nothing to sum up for an amount the plan refuses, or before the loan is read.
    expect(repaySummary({ ...input, installment: false, plan: plan('0') }, fmt)).toEqual([])
    expect(repaySummary({ unsent: false, installment: false, total, repayment }, fmt)).toEqual([])
  })

  it('states a saved payment by its kind, never by the amount typed', () => {
    const input = { unsent: true, plan: full, total, repayment }
    expect(repaySummary({ ...input, installment: true, owed, held }, fmt)).toEqual([
      { label: 'You pay', value: 'The saved installment' },
    ])
    expect(repaySummary({ ...input, installment: false, owed, held }, fmt)).toEqual([
      { label: 'You repay', value: '12,795.9 TEST' },
      { label: 'Collateral back to you', value: '0.22587053 tL-BTC' },
    ])
    expect(repaySummary({ ...input, installment: false }, fmt)).toEqual([
      { label: 'You repay', value: 'What the loan owes' },
      { label: 'Collateral back to you', value: 'What the loan holds' },
    ])
  })
})

describe('paymentLabel', () => {
  it('names the payment as My loans names its link: Pay for an installment, Repay in full', () => {
    const asset = { decimals: 3, symbol: 'TEST' }
    expect(paymentLabel(installment, 10_000_000n, asset)).toBe('Pay 3,000.00 TEST')
    expect(paymentLabel(full, 10_000_000n, asset)).toBe('Repay 12,795.90 TEST')
    expect(paymentLabel(plan('0'), 10_000_000n, asset)).toBe('Repay')
    expect(paymentLabel(undefined, 10_000_000n, asset)).toBe('Repay')
  })
})

describe('paymentEyebrow', () => {
  const asset = { decimals: 3, symbol: 'TEST' }
  const savedInstallment = { kind: 'private_installment' } as const
  const savedRepayment = { kind: 'private_repay_offer' } as const

  it('names a saved installment as its summary does, whatever the form would pay', () => {
    const named = 'Pay the saved installment'
    expect(paymentEyebrow({ saved: savedInstallment, plan: full, owed }, 10_000_000n, asset)).toBe(
      named,
    )
    // The loan unread: no plan, no figure owed.
    expect(
      paymentEyebrow(
        { saved: savedInstallment, plan: undefined, owed: undefined },
        10_000_000n,
        asset,
      ),
    ).toBe(named)
  })

  it('names a saved full repayment by what the loan owes, or Repay while it is unread', () => {
    // An installment typed before does not rename it.
    expect(
      paymentEyebrow({ saved: savedRepayment, plan: installment, owed }, 10_000_000n, asset),
    ).toBe('Repay 12,795.90 TEST')
    expect(
      paymentEyebrow(
        { saved: savedRepayment, plan: undefined, owed: undefined },
        10_000_000n,
        asset,
      ),
    ).toBe('Repay')
  })

  it("names a fresh payment as the form's action", () => {
    expect(paymentEyebrow({ saved: undefined, plan: installment, owed }, 10_000_000n, asset)).toBe(
      'Pay 3,000.00 TEST',
    )
    expect(paymentEyebrow({ saved: undefined, plan: full, owed }, 10_000_000n, asset)).toBe(
      'Repay 12,795.90 TEST',
    )
  })
})

// F8: the stepper names a saved payment only when it was saved before this panel's run, or when the
// panel broadcasts it again; a fresh run keeps its own plan's name and rows from start to finish.
describe('shownSavedPayment', () => {
  const cold = { txid: 'saved before the panel ran' }
  const own = { txid: "this panel's fresh run" }

  it('names a payment saved before the run, opened cold', () => {
    expect(shownSavedPayment({ unsent: cold, sent: undefined, freshRun: false })).toBe(cold)
  })

  it('names it on through its broadcast again, once it is no longer unsent', () => {
    expect(shownSavedPayment({ unsent: cold, sent: cold, freshRun: false })).toBe(cold)
    expect(shownSavedPayment({ unsent: undefined, sent: cold, freshRun: false })).toBe(cold)
  })

  it("keeps a fresh run's own plan when its record appears mid-run, and through a retry", () => {
    // Saved before its broadcast: the page lists it unsent meanwhile.
    expect(shownSavedPayment({ unsent: own, sent: undefined, freshRun: true })).toBeUndefined()
    // Its broadcast failed, and it is broadcast again: still the run's own.
    expect(shownSavedPayment({ unsent: own, sent: own, freshRun: true })).toBeUndefined()
    expect(shownSavedPayment({ unsent: undefined, sent: own, freshRun: true })).toBeUndefined()
  })
})

// F3: a saved payment reached without the loan is stated by its kind alone.
describe('savedPaymentFacts', () => {
  it('names and states a saved payment without any figure of the loan', () => {
    expect(savedPaymentFacts(false, fmt)).toEqual({
      eyebrow: 'Repay',
      rows: [
        { label: 'You repay', value: 'What the loan owes' },
        { label: 'Collateral back to you', value: 'What the loan holds' },
      ],
    })
    expect(savedPaymentFacts(true, fmt)).toEqual({
      eyebrow: 'Pay the saved installment',
      rows: [{ label: 'You pay', value: 'The saved installment' }],
    })
  })
})

describe('dueLine', () => {
  it('writes when the loan is due', () => {
    const now = Date.UTC(2026, 11, 2, 12)
    expect(dueLine(74 * 1440, now)).toBe('Due in 74 days, by 14 February 2027')
    expect(dueLine(-2 * 1440, now)).toBe('Overdue by 2 days')
    expect(dueLine(0, now)).toBe('Due now')
    expect(dueLine(null, now)).toBeNull()
  })
})
