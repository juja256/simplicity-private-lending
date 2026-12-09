import { describe, expect, it } from 'vitest'

import {
  creationCoinsProblem,
  creationFeeBudgetSats,
  creationMaxCollateral,
  pickCreationCoins,
} from './wallet'

/** Testnet's usual fee rate, sat/kvb. */
const FEE_RATE = 100

const value = (coin: bigint) => coin

/** Whether `pickCreationCoins` finds coins for `collateral`. */
function picks(coins: bigint[], collateral: bigint, feeRate = FEE_RATE): boolean {
  try {
    pickCreationCoins(coins, value, collateral, feeRate)
    return true
  } catch {
    return false
  }
}

// Battle-test finding F8: "You lock" says how much the wallet can lock, by the rule that keeps
// "Lock collateral and send" disabled, `pickCreationCoins`: never a different number.
describe('creationMaxCollateral', () => {
  it('is the most collateral the coins are picked for, and one sat more is refused', () => {
    const wallets: [bigint[], number][] = [
      // After a split: four coins of 2,000 sats and the rest, as in the battle test.
      [[2_000n, 2_000n, 2_000n, 2_000n, 194_140n], FEE_RATE],
      [[2_000n, 2_000n, 2_000n, 2_000n, 194_140n], 2_000],
      // Two tiny coins: the fee comes out of the collateral coins too.
      [[10n, 10n, 200_000n], FEE_RATE],
      [[10n, 10n, 50_000n, 70_000n, 3_000n], 300],
      // A coin below what its input adds to the fee: picking it lowers what can be locked.
      [[1n, 1n, 1n, 100_000n], FEE_RATE],
      [[500n, 700n, 900n, 1_100n, 1_300n, 1_500n], 1_000],
    ]
    for (const [coins, feeRate] of wallets) {
      const most = creationMaxCollateral(coins, value, feeRate)
      expect(most).not.toBeNull()
      expect(picks(coins, most ?? 0n, feeRate)).toBe(true)
      expect(picks(coins, (most ?? 0n) + 1n, feeRate)).toBe(false)
    }
  })

  it('agrees with `pickCreationCoins` on 500 wallets of 3 to 8 coins', () => {
    // A fixed Lehmer sequence (MINSTD), exact in a double: the same wallets every run.
    let seed = 20_261_208
    const next = (below: number) => {
      seed = (seed * 48_271) % 2_147_483_647
      return seed % below
    }
    for (let wallet = 0; wallet < 500; wallet++) {
      const coins = Array.from({ length: 3 + next(6) }, () =>
        BigInt(next(4) === 0 ? 1 + next(600) : 1 + next(300_000)),
      )
      const feeRate = [100, 250, 1_000, 5_000][next(4)] ?? FEE_RATE
      const most = creationMaxCollateral(coins, value, feeRate) ?? 0n
      if (most > 0n) expect(picks(coins, most, feeRate)).toBe(true)
      expect(picks(coins, most + 1n, feeRate)).toBe(false)
    }
  })

  it('keeps the two smallest coins out of the collateral, when they cover the fee', () => {
    // 202,140 sats held; the two coins of 2,000 issue the tokens and pay the fee.
    expect(creationMaxCollateral([2_000n, 2_000n, 2_000n, 2_000n, 194_140n], value, FEE_RATE)).toBe(
      198_140n,
    )
  })

  it('takes the fee out of the rest, when the two smallest do not cover it', () => {
    expect(creationMaxCollateral([10n, 10n, 200_000n], value, FEE_RATE)).toBe(
      200_020n - creationFeeBudgetSats(3, FEE_RATE),
    )
  })

  it('leaves out a coin that adds more to the fee than it holds', () => {
    // With the coin of 1 sat, the reserve for 4 inputs is more than 1 sat above the one for 3.
    expect(creationFeeBudgetSats(4, FEE_RATE) - creationFeeBudgetSats(3, FEE_RATE)).toBeGreaterThan(
      1n,
    )
    expect(creationMaxCollateral([1n, 1n, 1n, 100_000n], value, FEE_RATE)).toBe(
      100_002n - creationFeeBudgetSats(3, FEE_RATE),
    )
  })

  it('is zero when the coins cannot pay the fee, and null below three coins', () => {
    expect(creationMaxCollateral([1n, 1n, 1n], value, FEE_RATE)).toBe(0n)
    expect(picks([1n, 1n, 1n], 1n)).toBe(false)
    expect(creationMaxCollateral([2_000n, 200_000n], value, FEE_RATE)).toBeNull()
    expect(creationMaxCollateral([], value, FEE_RATE)).toBeNull()
  })
})

describe('creationCoinsProblem', () => {
  it("is null when the coins pay the collateral, and else `pickCreationCoins`'s message", () => {
    const coins = [2_000n, 2_000n, 2_000n, 2_000n, 194_140n]
    expect(creationCoinsProblem(coins, value, 198_140n, FEE_RATE)).toBeNull()
    expect(creationCoinsProblem(coins, value, 198_141n, FEE_RATE)).toMatch(
      /cannot pay this collateral and a fee reserve of/,
    )
    expect(creationCoinsProblem([2_000n, 200_000n], value, 1n, FEE_RATE)).toMatch(
      /Your wallet has 2\. Split your coins first\.$/,
    )
  })
})
