import { describe, expect, it } from 'vitest'

import { collateralLeft } from '@/privateLending/collateralFigures'

import { detailsCollateral, detailsItemName } from './offerDetails'

const format = (amount: bigint) => `${amount} sat`
const idle = { status: 'idle' } as const

describe('detailsItemName', () => {
  it('names a proposal until a lender accepts it, then a loan, on either side', () => {
    expect(detailsItemName('pending')).toBe('Proposal')
    expect(detailsItemName('cancelled')).toBe('Proposal')
    for (const status of ['active', 'repaid', 'claimed', 'liquidated'] as const) {
      expect(detailsItemName(status)).toBe('Loan')
    }
  })
})

describe('detailsCollateral', () => {
  // The battle test's loan: 10,000 locked, 5,005 held after an installment released 4,995.
  it('shows what an active loan holds now, not what was locked at its creation', () => {
    const read = collateralLeft(10_000n, { collateral: 5_005n }, idle)
    expect(detailsCollateral('active', 10_000n, read, format)).toEqual({
      value: '5005 sat',
      note: 'Installments released 4995 sat of the 10000 sat locked.',
    })
    // found by the lender's search
    const found = collateralLeft(10_000n, {}, { status: 'success', amount: 5_005n })
    expect(detailsCollateral('active', 10_000n, found, format).value).toBe('5005 sat')
    // nothing released yet: the loan holds all it locked
    const whole = collateralLeft(10_000n, { collateral: 10_000n }, idle)
    expect(detailsCollateral('active', 10_000n, whole, format)).toEqual({ value: '10000 sat' })
  })

  it('never shows the collateral locked as held while the loan is read or searched', () => {
    expect(detailsCollateral('active', 10_000n, { kind: 'unread' }, format)).toEqual({
      value: 'reading the loan…',
    })
    expect(detailsCollateral('active', 10_000n, { kind: 'computing' }, format)).toEqual({
      value: 'computing…',
    })
    expect(detailsCollateral('active', 10_000n, { kind: 'unknown' }, format)).toEqual({
      value: 'What the loan still holds',
    })
  })

  it('shows nothing held once the loan closed, with where the collateral went', () => {
    // a repaid loan's last read is of its loan output before the close: not what it holds now
    const beforeClose = collateralLeft(10_000n, { collateral: 5_005n }, idle)
    for (const status of ['repaid', 'claimed'] as const) {
      expect(detailsCollateral(status, 10_000n, beforeClose, format)).toEqual({
        value: '0 sat',
        note: 'The full repayment released all 10000 sat.',
      })
    }
    expect(detailsCollateral('liquidated', 10_000n, beforeClose, format)).toEqual({
      value: '0 sat',
      note: 'The liquidation took what it held.',
    })
    expect(detailsCollateral('cancelled', 10_000n, { kind: 'unread' }, format)).toEqual({
      value: '0 sat',
      note: 'The cancellation gave back all 10000 sat.',
    })
  })

  it('shows what a proposal locks', () => {
    expect(detailsCollateral('pending', 10_000n, { kind: 'unread' }, format)).toEqual({
      value: '10000 sat',
    })
  })
})
