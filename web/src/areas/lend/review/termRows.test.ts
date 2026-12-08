import { describe, expect, it } from 'vitest'

import type { AmountFormat } from '@/areas/amountFormat'
import { BLOCKS_PER_DAY, type PairTermsInput, type TermsPair } from '@/privateLending/lenderTerms'
import type { TermsVerdict } from '@/privateLending/proposalCheck'
import { formatCollateralUnits, formatPrincipalUnits } from '@/utils/format'

import { termRows, uncheckedPill } from './termRows'

const fmt: AmountFormat = {
  principal: units => `${formatPrincipalUnits(units, 3)} TEST`,
  collateral: units => `${formatCollateralUnits(units, 8)} tL-BTC`,
}

const pair: TermsPair = {
  collateral: { id: 'c'.repeat(64), decimals: 8, symbol: 'tL-BTC' },
  principal: { id: 'd'.repeat(64), decimals: 3, symbol: 'TEST' },
}

const ownPair: PairTermsInput = {
  principal_asset: 'd'.repeat(64),
  collateral_asset: 'c'.repeat(64),
  min_apr_bps: 600,
  max_principal_per_collateral: '6200000',
  min_term_days: 30,
  max_term_days: 180,
  min_principal: '1000000',
  max_principal: '50000000',
}

/** 5,000 TEST against 0.85 tL-BTC: 5,882.3529… TEST per tL-BTC. */
const proposal = {
  principal: 5_000_000n,
  collateral: 85_000_000n,
  aprBps: 700n,
  termBlocks: 90 * BLOCKS_PER_DAY,
}

describe('termRows', () => {
  it("compares each of the four terms with the lender's own", () => {
    const { pill, rows } = termRows({ kind: 'within' }, ownPair, proposal, pair, fmt)
    expect(pill).toEqual({ tone: 'good', text: 'Within all four' })
    expect(rows.map(r => [r.label, r.yours, r.within])).toEqual([
      ['Principal', '1,000 to 50,000', true],
      ['Principal per tL-BTC', 'up to 6,200', true],
      ['APR', 'at least 6 %', true],
      ['Term', '30 to 180 days', true],
    ])
    // The rate with two decimals, rounded up: 5,882.3529… reads 5,882.36.
    expect(rows.map(r => r.value)).toEqual(['5,000 TEST', '5,882.36 TEST', '7 %', '90 days'])
  })

  it('marks the rate by the verdict on the exact rate, whatever its text rounds to', () => {
    // 6,200.001 TEST against 1 tL-BTC is above the lender's 6,200: outside, though both read
    // about the same.
    const above = { ...proposal, principal: 6_200_001n, collateral: 100_000_000n }
    const outside: TermsVerdict = {
      kind: 'outside',
      breaches: ['CollateralBelowMinimum'],
      labels: [],
    }
    const { rows } = termRows(outside, ownPair, above, pair, fmt)
    expect(rows[1]).toEqual({
      label: 'Principal per tL-BTC',
      value: '6,200.01 TEST',
      yours: 'up to 6,200',
      within: false,
    })
  })

  it('marks the terms a proposal breaks', () => {
    const outside = {
      kind: 'outside',
      breaches: ['AprBelowMinimum', 'TermBelowRange'],
      labels: [],
    } as const
    const { pill, rows } = termRows(outside, ownPair, proposal, pair, fmt)
    expect(pill).toEqual({ tone: 'warning', text: 'Outside 2 of 4' })
    expect(rows.filter(r => !r.within).map(r => r.label)).toEqual(['APR', 'Term'])
  })

  it('rounds the exact rate up, so that one above the cap never reads as the cap', () => {
    const cap = { ...ownPair, max_principal_per_collateral: '6000000' }
    const outside: TermsVerdict = {
      kind: 'outside',
      breaches: ['CollateralBelowMinimum'],
      labels: [],
    }
    const rate = (collateral: bigint) =>
      termRows(outside, cap, { ...proposal, principal: 1_000_000n, collateral }, pair, fmt).rows[1]
    // 1,000 TEST against 0.16666666 tL-BTC is 6,000.00024: never "6,000" beside "up to 6,000".
    expect(rate(16_666_666n)).toMatchObject({
      value: '6,000.01 TEST',
      yours: 'up to 6,000',
      within: false,
    })
    // 1,000 TEST against 0.16666 tL-BTC is 6,000.2400096.
    expect(rate(16_666_000n).value).toBe('6,000.25 TEST')
  })

  it('counts each term once, whichever of its ends a proposal breaks', () => {
    const outside: TermsVerdict = {
      kind: 'outside',
      breaches: ['PrincipalAboveRange', 'CollateralBelowMinimum'],
      labels: [],
    }
    const { pill, rows } = termRows(outside, ownPair, proposal, pair, fmt)
    expect(pill).toEqual({ tone: 'warning', text: 'Outside 2 of 4' })
    expect(rows.filter(r => !r.within).map(r => r.label)).toEqual([
      'Principal',
      'Principal per tL-BTC',
    ])
  })

  it('marks every term of a pair the lender does not lend', () => {
    const outside: TermsVerdict = {
      kind: 'outside',
      breaches: ['UnsupportedPair'],
      labels: ['pair you do not lend'],
    }
    const { pill, rows } = termRows(outside, undefined, proposal, pair, fmt)
    expect(pill).toEqual({ tone: 'warning', text: 'A pair you do not lend' })
    expect(rows.map(r => [r.label, r.yours, r.within])).toEqual([
      ['Principal', 'none', false],
      ['Principal per tL-BTC', 'none', false],
      ['APR', 'none', false],
      ['Term', 'none', false],
    ])
  })

  it('writes one figure for a range whose ends are equal, and a dash for a figure not known', () => {
    const narrow = { ...ownPair, min_term_days: 1, max_term_days: 1, min_principal: '50000000' }
    const unknown = { ...proposal, collateral: null, aprBps: null }
    const { rows } = termRows({ kind: 'within' }, narrow, unknown, pair, fmt)
    expect(rows.map(r => [r.value, r.yours])).toEqual([
      ['5,000 TEST', '50,000'],
      ['–', 'up to 6,200'],
      ['–', 'at least 6 %'],
      ['90 days', '1 day'],
    ])
  })

  it('lists no rows when the lender has no terms, or they do not verify', () => {
    expect(
      termRows({ kind: 'unknown', reason: 'no-terms' }, undefined, proposal, pair, fmt),
    ).toEqual({ pill: { tone: 'warning', text: 'No terms published' }, rows: [] })
    expect(
      termRows({ kind: 'unknown', reason: 'unverified' }, undefined, proposal, pair, fmt).pill.text,
    ).toBe('Your terms do not verify')
  })
})

describe('uncheckedPill', () => {
  it('says why a proposal is not checked yet, in the words of the badges', () => {
    expect(uncheckedPill(true, undefined)).toEqual({ tone: 'neutral', text: 'Not checked' })
    expect(uncheckedPill(false, 'unconfirmed')).toEqual({
      tone: 'neutral',
      text: 'Not confirmed yet',
    })
    expect(uncheckedPill(false, 'failed')).toEqual({
      tone: 'neutral',
      text: 'Could not read the chain',
    })
    expect(uncheckedPill(false, undefined)).toEqual({ tone: 'neutral', text: 'Checking…' })
  })
})
