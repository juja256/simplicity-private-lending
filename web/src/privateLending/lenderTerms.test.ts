import { describe, expect, it } from 'vitest'

import {
  amountDecimalsError,
  BLOCKS_PER_DAY,
  describePairTerms,
  type LenderTermsInput,
  pairTermRows,
  pairTermsFromForm,
  type PairTermsInput,
  proposalExpiry,
  proposalExpiryIsStale,
  TERM_MARGIN_BLOCKS,
  termBlocksOf,
  type TermsPair,
  termsToPublish,
  unitsFromDecimal,
} from './lenderTerms'

describe('the term rule', () => {
  const tip = 1_000_000
  const days = 30
  const expiry = proposalExpiry(tip, days)

  it('sets the expiry the days and the margin after the tip', () => {
    expect(expiry).toBe(tip + days * BLOCKS_PER_DAY + TERM_MARGIN_BLOCKS)
    expect(TERM_MARGIN_BLOCKS).toBe(60)
  })

  it('counts the chosen days for a creation one block after the tip', () => {
    expect(termBlocksOf(expiry, tip + 1)).toBe(days * BLOCKS_PER_DAY)
  })

  it('counts the chosen days for a creation the margin after the tip', () => {
    expect(termBlocksOf(expiry, tip + TERM_MARGIN_BLOCKS)).toBe(days * BLOCKS_PER_DAY)
  })

  it('counts a day less for a creation one block later', () => {
    expect(termBlocksOf(expiry, tip + TERM_MARGIN_BLOCKS + 1)).toBe((days - 1) * BLOCKS_PER_DAY)
  })

  it('counts no term for an expiry at or before the creation block', () => {
    expect(termBlocksOf(expiry, expiry)).toBe(0)
    expect(termBlocksOf(expiry, expiry + 1)).toBe(0)
    expect(termBlocksOf(expiry, expiry + 10 * BLOCKS_PER_DAY)).toBe(0)
  })

  it('counts no term for an expiry less than a day after the creation block', () => {
    expect(termBlocksOf(expiry, expiry - BLOCKS_PER_DAY + 1)).toBe(0)
    expect(termBlocksOf(expiry, expiry - BLOCKS_PER_DAY)).toBe(BLOCKS_PER_DAY)
  })

  it('keeps an expiry while a creation in the next block counts the chosen days', () => {
    expect(proposalExpiryIsStale(expiry, tip, days)).toBe(false)
    expect(proposalExpiryIsStale(expiry, tip + 1, days)).toBe(false)
    // The last tip whose next block is within the margin: tip + 59, confirming at tip + 60.
    expect(proposalExpiryIsStale(expiry, tip + TERM_MARGIN_BLOCKS - 1, days)).toBe(false)
  })

  it('refuses an expiry once a creation in the next block would count a day less', () => {
    expect(proposalExpiryIsStale(expiry, tip + TERM_MARGIN_BLOCKS, days)).toBe(true)
    expect(proposalExpiryIsStale(expiry, tip + BLOCKS_PER_DAY, days)).toBe(true)
  })
})

describe('the terms a lender publishes', () => {
  const pair: TermsPair = {
    collateral: { id: 'cc'.repeat(32), symbol: 'C', decimals: 8 },
    principal: { id: 'dd'.repeat(32), symbol: 'P', decimals: 2 },
  }
  const configured: PairTermsInput = {
    principal_asset: pair.principal.id,
    collateral_asset: pair.collateral.id,
    min_apr_bps: 600,
    max_principal_per_collateral: '5000000',
    min_term_days: 1,
    max_term_days: 30,
    min_principal: '100',
    max_principal: '100000',
  }
  const published: PairTermsInput = { ...configured, min_apr_bps: 500, max_term_days: 60 }
  const other: PairTermsInput = { ...configured, principal_asset: 'ab'.repeat(32) }
  const formTerms: LenderTermsInput = { pairs: [configured] }

  it("publishes the form's pair alone without verified terms", () => {
    expect(termsToPublish(formTerms, null, pair)).toEqual({ pairs: [configured] })
  })

  it("replaces the verified terms' configured pair with the form's", () => {
    expect(termsToPublish(formTerms, { pairs: [published] }, pair)).toEqual({
      pairs: [configured],
    })
  })

  it('names the lowest APR in its error, the word of its field', () => {
    // F12: the field is "Lowest APR"; its error said "minimum APR".
    const form = {
      minAprPercent: '6.255',
      maxPrincipalPerCollateral: '50000',
      minTermDays: '1',
      maxTermDays: '30',
      minPrincipal: '1',
      maxPrincipal: '1000',
    }
    expect(pairTermsFromForm(form, pair).errors?.minAprPercent).toBe(
      'Enter the lowest APR as a percent, such as 6 or 6.25.',
    )
  })

  it('keeps the verified pairs for other assets', () => {
    expect(termsToPublish(formTerms, { pairs: [published, other] }, pair)).toEqual({
      pairs: [configured, other],
    })
  })
})

describe('describePairTerms', () => {
  const principal = { id: 'aa'.repeat(32), decimals: 3, symbol: 'TEST' }
  const collateral = { id: 'bb'.repeat(32), decimals: 8, symbol: 'tL-BTC' }
  const pair: PairTermsInput = {
    principal_asset: principal.id,
    collateral_asset: collateral.id,
    min_apr_bps: 600,
    max_principal_per_collateral: '6200000',
    min_term_days: 30,
    max_term_days: 180,
    min_principal: '100000',
    max_principal: '5000000',
  }

  it('writes the terms as a lender publishes them', () => {
    expect(describePairTerms(pair, principal, collateral)).toEqual([
      'APR at least 6 %',
      'Up to 6,200 TEST per tL-BTC',
      '30 to 180 days',
      '100 to 5,000 TEST',
    ])
  })

  it('writes equal ends once', () => {
    const terms = (changes: Partial<PairTermsInput>) =>
      describePairTerms({ ...pair, ...changes }, principal, collateral)
    expect(terms({ min_term_days: 1, max_term_days: 1 })[2]).toBe('1 day')
    expect(terms({ min_term_days: 90, max_term_days: 90 })[2]).toBe('90 days')
    expect(terms({ min_principal: '5000000', max_principal: '5000000' })[3]).toBe('5,000 TEST')
  })

  it('writes a fraction of the rate with two decimals, rounded up', () => {
    const rate = (value: string) =>
      describePairTerms({ ...pair, max_principal_per_collateral: value }, principal, collateral)[1]
    expect(rate('6200500')).toBe('Up to 6,200.50 TEST per tL-BTC')
    expect(rate('6200501')).toBe('Up to 6,200.51 TEST per tL-BTC')
  })
})

describe('pairTermRows', () => {
  const principal = { id: 'aa'.repeat(32), decimals: 3, symbol: 'TEST' }
  const collateral = { id: 'bb'.repeat(32), decimals: 8, symbol: 'tL-BTC' }
  // describePairTerms' pair, lending 1,000 to 50,000 TEST.
  const pair: PairTermsInput = {
    principal_asset: principal.id,
    collateral_asset: collateral.id,
    min_apr_bps: 600,
    max_principal_per_collateral: '6200000',
    min_term_days: 30,
    max_term_days: 180,
    min_principal: '1000000',
    max_principal: '50000000',
  }

  it("gives a pair's terms as the lender card's rows", () => {
    expect(pairTermRows(pair, principal, collateral)).toEqual([
      { label: 'APR from', value: '6 %' },
      { label: 'Per tL-BTC up to', value: '6,200 TEST' },
      { label: 'Term', value: '30 to 180 days' },
      { label: 'Loan size', value: '1,000 to 50,000 TEST' },
    ])
  })

  it('writes equal ends once, as describePairTerms does', () => {
    const rows = pairTermRows(
      { ...pair, min_term_days: 1, max_term_days: 1, min_principal: '50000000' },
      principal,
      collateral,
    )
    expect(rows[2]).toEqual({ label: 'Term', value: '1 day' })
    expect(rows[3]).toEqual({ label: 'Loan size', value: '50,000 TEST' })
  })
})

describe('amountDecimalsError', () => {
  it('is the one error for an amount with more decimals than its asset has', () => {
    expect(amountDecimalsError(3)).toBe('Enter an amount with at most 3 decimals.')
    expect(amountDecimalsError(8)).toBe('Enter an amount with at most 8 decimals.')
    expect(amountDecimalsError(1)).toBe('Enter an amount with at most 1 decimal.')
    expect(() => unitsFromDecimal('1.2345', 3)).toThrow('Enter an amount with at most 3 decimals.')
  })
})
