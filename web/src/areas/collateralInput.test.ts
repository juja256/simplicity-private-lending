import { describe, expect, it } from 'vitest'

import { collateralInput } from './collateralInput'

const ASSET = { decimals: 8, symbol: 'tL-BTC' }
const LBTC = collateralInput('lbtc', ASSET, 'tLsats')
const SATS = collateralInput('sats', ASSET, 'tLsats')
/** The sats field's refusal: whole sats, and how many make a coin, for one who typed a decimal. */
const WHOLE = 'Enter a whole number of tLsats, with no decimals: 1 tL-BTC is 100,000,000 tLsats.'

describe('collateralInput', () => {
  it('takes whole coins in L-BTC, as the field always has', () => {
    expect(LBTC).toMatchObject({ denomination: 'lbtc', unit: 'tL-BTC', inputMode: 'decimal' })
    expect(LBTC.parse('0.085')).toBe(8_500_000n)
    expect(LBTC.parse(' 1 ')).toBe(100_000_000n)
    expect(LBTC.text(8_500_000n)).toBe('0.085')
    // Never grouped: the text is what the field shows and the demo reads back.
    expect(LBTC.text(1n << 44n)).toBe('175921.86044416')
    expect(() => LBTC.parse('8,500,000')).toThrow('Enter a number, such as 12 or 0.5.')
    expect(() => LBTC.parse('0.123456789')).toThrow('Enter an amount with at most 8 decimals.')
    expect(() => LBTC.parse('')).toThrow('Enter a number, such as 12 or 0.5.')
  })

  it('takes whole sats in sats, grouped or not', () => {
    expect(SATS).toMatchObject({ denomination: 'sats', unit: 'tLsats', inputMode: 'numeric' })
    expect(SATS.parse('8,500,000')).toBe(8_500_000n)
    expect(SATS.parse('8500000')).toBe(8_500_000n)
    expect(SATS.parse(' 8,500,000 ')).toBe(8_500_000n)
    expect(SATS.parse('0')).toBe(0n)
    expect(SATS.parse('1,000')).toBe(1_000n)
  })

  // Fix round 1: the field writes the digits alone, so that adding or deleting one digit of the
  // text it wrote still reads as an amount; grouping it would make the commas wrong at once.
  it('writes whole sats ungrouped, so an edit of one digit of its text still reads', () => {
    const shown = SATS.text(8_500_000n)
    expect(shown).toBe('8500000')
    for (let at = 0; at <= shown.length; at++) {
      const added = `${shown.slice(0, at)}1${shown.slice(at)}`
      expect(SATS.parse(added), added).toBe(BigInt(added))
    }
    for (let at = 0; at < shown.length; at++) {
      const removed = `${shown.slice(0, at)}${shown.slice(at + 1)}`
      expect(SATS.parse(removed), removed).toBe(BigInt(removed))
    }
  })

  it('refuses in sats anything but whole sats, and more than a u64', () => {
    for (const text of ['0.5', '0.085', '8,50,000', '1,0000', '8.500.000', '-1', '1e6', '', ' ']) {
      expect(() => SATS.parse(text), text).toThrow(WHOLE)
    }
    expect(SATS.parse('18,446,744,073,709,551,615')).toBe(2n ** 64n - 1n)
    expect(() => SATS.parse('18446744073709551616')).toThrow('The amount is too large.')
  })

  // Fix round 1: "0,085" is 0.085 to one who writes decimals with a comma, so a group may not
  // start with a zero. Nor may digits: whole sats are written without leading zeros, and "0085" is
  // most likely a decimal with its separator lost. Zero itself is "0".
  it('refuses in sats a leading zero, grouped or not, which a decimal comma would give', () => {
    for (const text of ['0,085', '00,000', '0,500', '0,000,001', '00', '0085', '0 085']) {
      expect(() => SATS.parse(text), text).toThrow(WHOLE)
    }
    expect(SATS.parse('0')).toBe(0n)
    expect(SATS.parse('100,085')).toBe(100_085n)
  })

  it('reads back exactly what it writes, in both units', () => {
    for (const units of [0n, 1n, 8_500_000n, 123_450_000_000n, 1n << 44n]) {
      expect(LBTC.parse(LBTC.text(units))).toBe(units)
      expect(SATS.parse(SATS.text(units))).toBe(units)
    }
  })
})
