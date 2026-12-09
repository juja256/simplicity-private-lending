import { describe, expect, it } from 'vitest'

import {
  formatCollateralUnits,
  formatDays,
  formatHeight,
  formatPerCollateralRate,
  formatPrincipalPerCollateral,
  formatPrincipalUnits,
} from './format'

describe('formatPrincipalUnits', () => {
  it('writes a whole amount without decimals', () => {
    expect(formatPrincipalUnits(500_000_000_000n, 8)).toBe('5,000')
    expect(formatPrincipalUnits(0n, 8)).toBe('0')
  })

  it('writes any other amount exactly, with two decimals at least', () => {
    expect(formatPrincipalUnits(1_279_590_000_000n, 8)).toBe('12,795.90')
    expect(formatPrincipalUnits(508_630_136_987n, 8)).toBe('5,086.30136987')
    expect(formatPrincipalUnits(150_000_000n, 8)).toBe('1.50')
    expect(formatPrincipalUnits(1n, 8)).toBe('0.00000001')
  })

  it('never writes more decimals than the asset has', () => {
    expect(formatPrincipalUnits(500_000n, 0)).toBe('500,000')
    expect(formatPrincipalUnits(15n, 1)).toBe('1.5')
  })

  it('writes a negative amount with its sign', () => {
    expect(formatPrincipalUnits(-1_279_590_000_000n, 8)).toBe('-12,795.90')
  })
})

describe('formatCollateralUnits', () => {
  it('writes an amount exactly, with its trailing zeros dropped', () => {
    expect(formatCollateralUnits(8_500_000n, 8)).toBe('0.085')
    expect(formatCollateralUnits(22_587_053n, 8)).toBe('0.22587053')
    expect(formatCollateralUnits(150_000_000n, 8)).toBe('1.5')
    expect(formatCollateralUnits(100_000_000n, 8)).toBe('1')
    expect(formatCollateralUnits(0n, 8)).toBe('0')
  })

  it('writes whole sats grouped, with no decimals', () => {
    expect(formatCollateralUnits(8_500_000n, 0)).toBe('8,500,000')
  })

  it('writes a negative amount with its sign', () => {
    expect(formatCollateralUnits(-8_500_000n, 8)).toBe('-0.085')
  })
})

describe('formatPerCollateralRate', () => {
  it('writes a rate with two decimals, rounded up', () => {
    expect(formatPerCollateralRate('58823.52941176')).toBe('58,823.53')
    expect(formatPerCollateralRate('58823.521')).toBe('58,823.53')
    expect(formatPerCollateralRate('0.001')).toBe('0.01')
  })

  it('keeps a rate of two decimals as it is, a single one padded', () => {
    expect(formatPerCollateralRate('6200.5')).toBe('6,200.50')
    expect(formatPerCollateralRate('6200.50')).toBe('6,200.50')
    expect(formatPerCollateralRate('58823.52')).toBe('58,823.52')
  })

  it('writes a whole rate without decimals', () => {
    expect(formatPerCollateralRate('62000')).toBe('62,000')
    expect(formatPerCollateralRate('62000.00')).toBe('62,000')
  })

  it('carries a rate rounded up into the whole, and keeps its two decimals', () => {
    expect(formatPerCollateralRate('999.995')).toBe('1,000.00')
    expect(formatPerCollateralRate('58823.999')).toBe('58,824.00')
  })
})

describe('formatPrincipalPerCollateral', () => {
  // TEST counts 3 decimals, tL-BTC and USDt 8.
  it('rounds the exact rate of two amounts up, never down to a base unit first', () => {
    // 1,000 TEST against 0.16666666 tL-BTC is 6,000.00024 TEST per tL-BTC.
    expect(formatPrincipalPerCollateral(1_000_000n, 16_666_666n, 3, 8)).toBe('6,000.01')
    // 1,000 TEST against 0.16666 tL-BTC is 6,000.2400096 TEST per tL-BTC.
    expect(formatPrincipalPerCollateral(1_000_000n, 16_666_000n, 3, 8)).toBe('6,000.25')
    // 5,000 USDt against 0.085 L-BTC is 58,823.5294… USDt per L-BTC.
    expect(formatPrincipalPerCollateral(500_000_000_000n, 8_500_000n, 8, 8)).toBe('58,823.53')
  })

  it('writes a whole rate without decimals, and any other with two', () => {
    // 12,000 USDt against 0.25 L-BTC: 48,000 exactly.
    expect(formatPrincipalPerCollateral(1_200_000_000_000n, 25_000_000n, 8, 8)).toBe('48,000')
    // 6,200.5 TEST against 1 tL-BTC.
    expect(formatPrincipalPerCollateral(6_200_500n, 100_000_000n, 3, 8)).toBe('6,200.50')
  })

  it('keeps the two decimals of a rate that is not whole but rounds up to one', () => {
    // 59,999.999 TEST against 10 tL-BTC is 5,999.9999 TEST per tL-BTC.
    expect(formatPrincipalPerCollateral(59_999_999n, 1_000_000_000n, 3, 8)).toBe('6,000.00')
  })
})

describe('formatDays', () => {
  it('counts days in the singular for one, grouped from a thousand', () => {
    expect(formatDays(1)).toBe('1 day')
    expect(formatDays(90)).toBe('90 days')
    expect(formatDays(1500)).toBe('1,500 days')
  })
})

describe('formatHeight', () => {
  it('groups a block height, as every page and dialog writes it', () => {
    expect(formatHeight(2_749_742)).toBe('2,749,742')
    expect(formatHeight(999)).toBe('999')
    expect(formatHeight(0)).toBe('0')
  })
})
