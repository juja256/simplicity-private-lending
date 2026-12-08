import { describe, expect, it } from 'vitest'

import { collateralInput } from './collateralInput'

const ASSET = { decimals: 8, symbol: 'tL-BTC' }
const LBTC = collateralInput('lbtc', ASSET, 'tLsats')
const SATS = collateralInput('sats', ASSET, 'tLsats')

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
    expect(SATS.text(8_500_000n)).toBe('8,500,000')
  })

  it('refuses in sats anything but whole sats, and more than a u64', () => {
    const whole = 'Enter a whole number of tLsats, such as 8,500,000.'
    for (const text of ['0.5', '0.085', '8,50,000', '1,0000', '8.500.000', '-1', '1e6', '', ' ']) {
      expect(() => SATS.parse(text), text).toThrow(whole)
    }
    expect(SATS.parse('18,446,744,073,709,551,615')).toBe(2n ** 64n - 1n)
    expect(() => SATS.parse('18446744073709551616')).toThrow('The amount is too large.')
  })

  it('reads back exactly what it writes, in both units', () => {
    for (const units of [0n, 1n, 8_500_000n, 123_450_000_000n, 1n << 44n]) {
      expect(LBTC.parse(LBTC.text(units))).toBe(units)
      expect(SATS.parse(SATS.text(units))).toBe(units)
    }
  })
})
