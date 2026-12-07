import { describe, expect, it } from 'vitest'

import { unitsToDecimal } from '@/privateLending/lenderTerms'
import { groupDecimalText } from '@/utils/decimalText'

import type { AmountFormat } from '../amountFormat'
import { bookFigures } from './bookFigures'
import type { BookSummary } from './bookSummary'
import { TIP } from './testItems'

const fmt: AmountFormat = {
  principal: units => `${groupDecimalText(unitsToDecimal(units, 8))} USDt`,
  collateral: units => `${groupDecimalText(unitsToDecimal(units, 8))} L-BTC`,
}

const summary: BookSummary = {
  waiting: 3,
  active: 12,
  lent: 18_400_000_000_000n,
  collateralHeld: 312_000_000n,
  collateralHeldExact: true,
  dueWithin7Days: 2,
  overdue: 1,
  repaid: 0n,
  claimable: 400_000_000_000n,
}

describe('bookFigures', () => {
  it('gives Proposals four figures and the loan book a fifth, ready to claim', () => {
    expect(bookFigures(summary, 'proposals', TIP, fmt).map(f => f.label)).toEqual([
      'active loans',
      'lent out',
      'collateral held',
      'due within 7 days, and overdue',
    ])
    expect(bookFigures(summary, 'loans', TIP, fmt).map(f => f.label)).toEqual([
      'active loans',
      'lent out',
      'collateral held',
      'due within 7 days, and overdue',
      'ready to claim',
    ])
  })

  it("writes the book's figures", () => {
    expect(bookFigures(summary, 'loans', TIP, fmt).map(f => f.value)).toEqual([
      '12',
      '184,000 USDt',
      '3.12 L-BTC',
      '2 and 1',
      '4,000 USDt',
    ])
  })

  it('says "at most" for collateral not yet known, and a dash for due dates while the tip is unknown', () => {
    const [, , held] = bookFigures(
      { ...summary, collateralHeldExact: false },
      'proposals',
      TIP,
      fmt,
    )
    expect(held.value).toBe('at most 3.12 L-BTC')
    expect(held.title).toBeDefined()

    const due = bookFigures(summary, 'proposals', 0, fmt)[3]
    expect(due).toEqual({
      label: 'due within 7 days, and overdue',
      value: '–',
      title: 'The chain tip is not known yet',
    })
    expect(bookFigures(summary, 'proposals', TIP, fmt)[3].value).toBe('2 and 1')
  })
})
