import { describe, expect, it } from 'vitest'

import type { AmountFormat } from '@/areas/amountFormat'
import { BLOCKS_PER_DAY, unitsToDecimal } from '@/privateLending/lenderTerms'
import { groupDecimalText } from '@/utils/decimalText'

import { aboutDate, receivedLine, reviewFacts, reviewTitle, signerNote } from './reviewFacts'

const fmt: AmountFormat = {
  principal: units => `${groupDecimalText(unitsToDecimal(units, 3))} TEST`,
  collateral: units => `${groupDecimalText(unitsToDecimal(units, 8))} tL-BTC`,
}

const terms = {
  principalAmount: 5_000_000n,
  collateralAmount: 8_500_000n,
  repaymentAmount: 5_086_300n,
  loanExpirationTime: 2_843_862,
}
const figures = { termBlocks: 129_600, aprBps: 700n }
/** 90 days of blocks before the expiry. */
const tip = 2_843_862 - 90 * BLOCKS_PER_DAY
const now = Date.UTC(2027, 0, 1, 12)

describe('reviewTitle', () => {
  it('titles the review with the principal and the term', () => {
    expect(reviewTitle(5_000_000n, 90 * BLOCKS_PER_DAY, fmt)).toBe('Lend 5,000 TEST for 90 days')
    expect(reviewTitle(5_000_000n, undefined, fmt)).toBe('Lend 5,000 TEST')
    expect(reviewTitle(5_000_000n, BLOCKS_PER_DAY, fmt)).toBe('Lend 5,000 TEST for 1 day')
  })
})

describe('reviewFacts', () => {
  it('gives the six figures of the loan, in the canvas order', () => {
    const facts = reviewFacts(terms, figures, tip, now, fmt)
    expect(facts.map(f => f.label)).toEqual([
      'Principal',
      'Collateral',
      'Repayment',
      'APR',
      'Term',
      'Expiry',
    ])
    expect(facts).toEqual([
      { label: 'Principal', value: '5,000 TEST', note: 'you lend' },
      { label: 'Collateral', value: '0.085 tL-BTC', note: 'locked in the loan now' },
      { label: 'Repayment', value: '5,086.3 TEST', note: '86.3 TEST of interest' },
      { label: 'APR', value: '7 %', note: 'from the amounts and the term' },
      { label: 'Term', value: '90 days', note: '129,600 blocks' },
      { label: 'Expiry', value: 'block 2,843,862', note: 'about 1 April 2027' },
    ])
  })

  it('shows no APR or term until the creation has a block, and no date without the tip', () => {
    const facts = reviewFacts(terms, undefined, 0, now, fmt)
    const byLabel = new Map(facts.map(fact => [fact.label, fact]))
    expect(byLabel.get('APR')?.value).toBe('–')
    expect(byLabel.get('Term')).toEqual({
      label: 'Term',
      value: '–',
      note: 'counted from the block the proposal confirmed in',
    })
    expect(byLabel.get('Expiry')).toEqual({ label: 'Expiry', value: 'block 2,843,862' })
    // An APR the wasm cannot give, such as for a term of 0.
    const noApr = reviewFacts(terms, { termBlocks: 0, aprBps: null }, tip, now, fmt)
    expect(noApr.find(fact => fact.label === 'APR')?.value).toBe('–')
  })
})

describe('aboutDate', () => {
  it('dates the expiry from the tip at a block a minute, and not at all while the tip is unknown', () => {
    expect(aboutDate(tip + 1440, tip, Date.UTC(2027, 0, 1, 12))).toBe('about 2 January 2027')
    expect(aboutDate(tip + 1440, 0, Date.UTC(2027, 0, 1, 12))).toBeUndefined()
  })
})

describe('receivedLine', () => {
  it("says when the proposal arrived and the block its creation confirmed in, by esplora's word", () => {
    const listed = tip - 10
    expect(receivedLine(tip, listed, { kind: 'confirmed', height: 2_714_202 })).toBe(
      'Received 10 min ago, created at block 2,714,202',
    )
    expect(receivedLine(tip, tip, { kind: 'unconfirmed' })).toBe(
      'Received just now, creation not confirmed yet',
    )
    expect(receivedLine(tip, listed, undefined)).toBe(
      'Received 10 min ago, creation not confirmed yet',
    )
    expect(receivedLine(tip, listed, { kind: 'failed' })).toBe(
      "Received 10 min ago, the creation's block could not be read",
    )
    expect(receivedLine(0, listed, { kind: 'confirmed', height: 2_714_202 })).toBe(
      'Created at block 2,714,202',
    )
  })
})

describe('signerNote', () => {
  it('says how each signer signs, and falls back to the wallet for any other', () => {
    expect(signerNote('jade')).toBe("You'll see the transaction and sign it on your Jade.")
    expect(signerNote('seed')).toBe('The app signs it with the seed phrase you connected.')
    expect(signerNote('sideswap')).toBe("You'll see the transaction and sign it in your wallet.")
    expect(signerNote(null)).toBe("You'll see the transaction and sign it in your wallet.")
  })
})
