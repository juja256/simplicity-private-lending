import { describe, expect, it } from 'vitest'

import { estimateFeeBudgetSats } from '@/lwk/weights'
import { fixtureFormat } from '@/pages/Components/lender/fixtures'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'

import {
  coinNotice,
  planSplit,
  proposeCoinNotice,
  SPLIT_EXTRA_WEIGHT_UNITS,
  SPLIT_SMALL_COIN_SATS,
  SPLIT_SMALL_COINS,
  SPLIT_WALLET_LAG_MS,
  splitAllowed,
  splitCanStart,
  splitOffer,
  splitSummaryRows,
  unsentSplit,
} from './splitCoins'

/** Testnet's usual fee rate, sat/kvb. */
const FEE_RATE = 100

const NOW = 1_800_000_000_000

function record(fields: Partial<PrivateTxRecord>): PrivateTxRecord {
  return {
    txid: 'cd'.repeat(32),
    kind: 'private_split_coins',
    walletScriptPubkey: '0014' + '00'.repeat(20),
    offerTxid: 'cd'.repeat(32),
    txHex: '00',
    broadcastStatus: 'broadcast',
    confirmationStatus: 'processing',
    confirmations: null,
    createdAt: NOW - 120_000,
    updatedAt: NOW - 120_000,
    ...fields,
  }
}

describe('planSplit', () => {
  it('refuses a wallet with no confirmed coin', () => {
    expect(planSplit([], v => v, FEE_RATE)).toStrictEqual({ ok: false, reason: 'no-coins' })
  })

  it('refuses while the fee rate is not loaded', () => {
    expect(planSplit([200_000n], v => v, 0)).toStrictEqual({ ok: false, reason: 'no-fee-rate' })
  })

  it('splits one coin into four small coins and the rest', () => {
    const plan = planSplit([200_000n], v => v, FEE_RATE)
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.inputs).toEqual([200_000n])
    expect(plan.coinsAfter).toBe(5)
    expect(plan.feeReserveSats).toBe(estimateFeeBudgetSats(SPLIT_EXTRA_WEIGHT_UNITS, FEE_RATE, 1))
    expect(plan.remainderSats).toBe(200_000n - 4n * 2_000n - plan.feeReserveSats)
  })

  it('spends the fewest coins, largest first', () => {
    const plan = planSplit([1_000n, 150_000n, 3_000n], v => v, FEE_RATE)
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.inputs).toEqual([150_000n])
    expect(plan.coinsAfter).toBe(3 - 1 + SPLIT_SMALL_COINS + 1)
  })

  it('adds coins until they cover the outputs, a reserve for every input, and the rest', () => {
    const plan = planSplit([6_000n, 9_000n, 5_000n], v => v, FEE_RATE)
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.inputs).toEqual([9_000n, 6_000n])
    expect(plan.feeReserveSats).toBe(estimateFeeBudgetSats(SPLIT_EXTRA_WEIGHT_UNITS, FEE_RATE, 2))
    expect(plan.remainderSats).toBe(15_000n - 8_000n - plan.feeReserveSats)
    expect(plan.coinsAfter).toBe(3 - 2 + 5)
  })

  it('keeps the coins it is given, whatever their type', () => {
    const coins = [
      { id: 'a', sats: 3_000n },
      { id: 'b', sats: 120_000n },
    ]
    const plan = planSplit(coins, coin => coin.sats, FEE_RATE)
    expect(plan.ok && plan.inputs).toEqual([coins[1]])
  })

  describe('at the boundary', () => {
    const reserve = estimateFeeBudgetSats(SPLIT_EXTRA_WEIGHT_UNITS, FEE_RATE, 1)
    const least = 4n * SPLIT_SMALL_COIN_SATS + reserve + 2_000n

    it('allows a remainder of exactly 2,000 sats', () => {
      const plan = planSplit([least], v => v, FEE_RATE)
      expect(plan.ok).toBe(true)
      if (!plan.ok) return
      expect(plan.remainderSats).toBe(2_000n)
      expect(plan.feeReserveSats).toBe(reserve)
    })

    it('refuses one sat less, and says how much is missing', () => {
      expect(planSplit([least - 1n], v => v, FEE_RATE)).toStrictEqual({
        ok: false,
        reason: 'too-small',
        needSats: 1n,
      })
    })
  })

  it('counts what is missing with every coin in, a reserve for each', () => {
    const coins = [1_000n, 2_000n]
    const need = 8_000n + estimateFeeBudgetSats(SPLIT_EXTRA_WEIGHT_UNITS, FEE_RATE, 2) + 2_000n
    expect(planSplit(coins, v => v, FEE_RATE)).toStrictEqual({
      ok: false,
      reason: 'too-small',
      needSats: need - 3_000n,
    })
  })
})

describe('splitAllowed', () => {
  it('allows a split with nothing saved', () => {
    expect(splitAllowed([])).toBe(true)
  })

  it('refuses a second split while one is saved and not confirmed, sent or not', () => {
    for (const broadcastStatus of ['built', 'broadcast'] as const) {
      expect(splitAllowed([record({ broadcastStatus, confirmationStatus: 'processing' })])).toBe(
        false,
      )
    }
  })

  it('allows a split once the saved one is confirmed', () => {
    expect(splitAllowed([record({ confirmationStatus: 'confirmed', confirmations: 1 })])).toBe(true)
    expect(splitAllowed([record({ confirmationStatus: 'finalized', confirmations: 2 })])).toBe(true)
  })

  it('lets go of a split whose tracking gave up', () => {
    expect(splitAllowed([record({ confirmationStatus: 'failed' })])).toBe(true)
  })

  it('refuses while an unsent proposal holds the coins', () => {
    const proposal = record({ kind: 'private_create_offer', broadcastStatus: 'built' })
    expect(splitAllowed([proposal])).toBe(false)
    expect(splitAllowed([{ ...proposal, confirmationStatus: 'failed' }])).toBe(false)
  })

  it('allows a split beside a sent proposal', () => {
    expect(
      splitAllowed([record({ kind: 'private_create_offer', broadcastStatus: 'broadcast' })]),
    ).toBe(true)
  })
})

describe('coinNotice', () => {
  const minutesAgo = (minutes: number) => NOW - minutes * 60_000

  it('shows nothing with enough coins', () => {
    expect(coinNotice(3, [], NOW)).toStrictEqual({ kind: 'none' })
    expect(coinNotice(3, [record({})], NOW)).toStrictEqual({ kind: 'none' })
  })

  it('says how many coins the wallet has when they are too few', () => {
    expect(coinNotice(2, [], NOW)).toStrictEqual({ kind: 'few', have: 2 })
    expect(coinNotice(0, [], NOW)).toStrictEqual({ kind: 'few', have: 0 })
  })

  it('waits for a split not yet confirmed', () => {
    expect(coinNotice(2, [record({})], NOW)).toStrictEqual({ kind: 'splitting' })
    expect(coinNotice(2, [record({ broadcastStatus: 'built' })], NOW)).toStrictEqual({
      kind: 'splitting',
    })
  })

  it('waits while the wallet lags a split just confirmed', () => {
    for (const confirmationStatus of ['confirmed', 'finalized'] as const) {
      const split = record({ confirmationStatus, confirmations: 1, updatedAt: minutesAgo(1) })
      expect(coinNotice(2, [split], NOW)).toStrictEqual({ kind: 'splitting' })
    }
  })

  it('counts the coins again once the lag is over', () => {
    for (const confirmationStatus of ['confirmed', 'finalized'] as const) {
      const split = record({ confirmationStatus, confirmations: 2, updatedAt: minutesAgo(10) })
      expect(coinNotice(2, [split], NOW)).toStrictEqual({ kind: 'few', have: 2 })
    }
  })

  it('ends the wait when the lag window closes', () => {
    const at = (updatedAt: number) =>
      coinNotice(2, [record({ confirmationStatus: 'confirmed', updatedAt })], NOW)
    expect(at(NOW - SPLIT_WALLET_LAG_MS + 1)).toStrictEqual({ kind: 'splitting' })
    expect(at(NOW - SPLIT_WALLET_LAG_MS)).toStrictEqual({ kind: 'few', have: 2 })
  })

  it('does not wait on a split whose tracking gave up', () => {
    expect(coinNotice(2, [record({ confirmationStatus: 'failed' })], NOW)).toStrictEqual({
      kind: 'few',
      have: 2,
    })
  })

  it('does not wait on other kinds of transaction', () => {
    const other = record({ kind: 'private_create_offer', broadcastStatus: 'built' })
    expect(coinNotice(2, [other], NOW)).toStrictEqual({ kind: 'few', have: 2 })
  })

  it('reads the clock when not given one', () => {
    const split = record({ confirmationStatus: 'confirmed', updatedAt: Date.now() })
    expect(coinNotice(2, [split])).toStrictEqual({ kind: 'splitting' })
  })
})

describe('splitSummaryRows', () => {
  const fmt = fixtureFormat('lbtc')
  /** An amount as the rows write it: its number and its unit kept on one line. */
  const whole = (amount: string) => amount.replaceAll(' ', '\u00a0')

  it('shows the coins now and after, and the fee at most, as the plan bounds them', () => {
    const plan = planSplit([200_000n], v => v, FEE_RATE)
    if (!plan.ok) throw new Error('no plan')
    const rows = splitSummaryRows({ ...plan, feeReserveSats: 300n }, 1, fmt)
    expect(rows).toEqual([
      {
        label: 'Coins',
        value: `1 now, 5 after: 4 of 0.00002\u00a0L-BTC and 1 of at least ${whole(fmt.collateral(plan.remainderSats))}`,
      },
      { label: 'Fee', value: `At most ${whole(fmt.collateral(300n))}` },
    ])
  })

  it('writes the amounts in the Balance unit', () => {
    const plan = planSplit([200_000n], v => v, FEE_RATE)
    if (!plan.ok) throw new Error('no plan')
    const [coins, fee] = splitSummaryRows(plan, 1, fixtureFormat('sats'))
    expect(coins.value).toMatch(
      /^1 now, 5 after: 4 of 2,000\u00a0tLsats and 1 of at least [\d,]+\u00a0tLsats$/,
    )
    expect(fee.value).toMatch(/^At most [\d,]+\u00a0tLsats$/)
  })
})

describe('splitCanStart', () => {
  const confirmedAgo = (ms: number) =>
    record({ confirmationStatus: 'confirmed', confirmations: 1, updatedAt: NOW - ms })

  it('starts a split with nothing saved', () => {
    expect(splitCanStart([], NOW)).toBe(true)
  })

  it('waits while a split is saved and not confirmed, sent or not', () => {
    for (const broadcastStatus of ['built', 'broadcast'] as const) {
      expect(splitCanStart([record({ broadcastStatus })], NOW)).toBe(false)
    }
  })

  it('waits while an unsent proposal holds the coins', () => {
    expect(
      splitCanStart([record({ kind: 'private_create_offer', broadcastStatus: 'built' })], NOW),
    ).toBe(false)
  })

  it('waits while the wallet may still count the coins a confirmed split spent', () => {
    for (const confirmationStatus of ['confirmed', 'finalized'] as const) {
      const split = record({ confirmationStatus, updatedAt: NOW - 60_000 })
      expect(splitCanStart([split], NOW)).toBe(false)
    }
    expect(splitCanStart([confirmedAgo(SPLIT_WALLET_LAG_MS - 1)], NOW)).toBe(false)
    expect(splitCanStart([confirmedAgo(SPLIT_WALLET_LAG_MS)], NOW)).toBe(true)
  })

  it('lets go of a split whose tracking gave up', () => {
    expect(splitCanStart([record({ confirmationStatus: 'failed' })], NOW)).toBe(true)
  })

  it('reads the clock when not given one', () => {
    const split = record({ confirmationStatus: 'confirmed', updatedAt: Date.now() })
    expect(splitCanStart([split])).toBe(false)
  })
})

describe('unsentSplit', () => {
  it('finds the split no broadcast accepted, its tracking given up or not', () => {
    const unsent = record({ broadcastStatus: 'built' })
    expect(unsentSplit([unsent])).toBe(unsent)
    const failed = record({ broadcastStatus: 'built', confirmationStatus: 'failed' })
    expect(unsentSplit([failed])).toBe(failed)
  })

  it('finds no split seen confirmed, whatever its broadcast status says', () => {
    for (const confirmationStatus of ['confirmed', 'finalized'] as const) {
      expect(
        unsentSplit([record({ broadcastStatus: 'built', confirmationStatus })]),
      ).toBeUndefined()
    }
  })

  it('finds no sent split, and no other kind', () => {
    expect(unsentSplit([record({ broadcastStatus: 'broadcast' })])).toBeUndefined()
    expect(
      unsentSplit([record({ kind: 'private_create_offer', broadcastStatus: 'built' })]),
    ).toBeUndefined()
  })
})

describe('splitOffer', () => {
  const unsent = record({ broadcastStatus: 'built' })
  const unsentProposal = record({ kind: 'private_create_offer', broadcastStatus: 'built' })

  it('offers a new split when one may start', () => {
    expect(splitOffer([], NOW)).toStrictEqual({ kind: 'new' })
  })

  // Review focus 1: never a second split; the dialog offers the saved one again.
  it('offers the saved split that no broadcast accepted, never a second one', () => {
    expect(splitOffer([unsent], NOW)).toStrictEqual({ kind: 'unsent', record: unsent })
    const failed = { ...unsent, confirmationStatus: 'failed' as const }
    expect(splitOffer([failed], NOW)).toStrictEqual({ kind: 'unsent', record: failed })
  })

  it('waits while a sent split waits to confirm, or for the wallet to count its coins', () => {
    expect(splitOffer([record({})], NOW)).toStrictEqual({ kind: 'wait', reason: 'split' })
    const confirmed = record({ confirmationStatus: 'confirmed', updatedAt: NOW - 60_000 })
    expect(splitOffer([confirmed], NOW)).toStrictEqual({ kind: 'wait', reason: 'split' })
  })

  // Review focus 3: a split just confirmed waits for the wallet, never offered again.
  it('waits on a split seen confirmed, whatever its broadcast status says', () => {
    const confirmed = record({
      broadcastStatus: 'built',
      confirmationStatus: 'confirmed',
      updatedAt: NOW - 60_000,
    })
    expect(splitOffer([confirmed], NOW)).toStrictEqual({ kind: 'wait', reason: 'split' })
    expect(proposeCoinNotice(2, [confirmed], NOW)).toStrictEqual({ kind: 'splitting' })
  })

  // Review focus 2: an unsent proposal holds the coins, a saved split's included.
  it('waits while an unsent proposal holds the coins', () => {
    expect(splitOffer([unsentProposal], NOW)).toStrictEqual({ kind: 'wait', reason: 'proposal' })
    expect(splitOffer([unsent, unsentProposal], NOW)).toStrictEqual({
      kind: 'wait',
      reason: 'proposal',
    })
  })
})

describe('proposeCoinNotice', () => {
  it('reads as coinNotice', () => {
    expect(proposeCoinNotice(3, [record({})], NOW)).toStrictEqual({ kind: 'none' })
    expect(proposeCoinNotice(2, [], NOW)).toStrictEqual({ kind: 'few', have: 2 })
    expect(proposeCoinNotice(2, [record({})], NOW)).toStrictEqual({ kind: 'splitting' })
  })

  it('does not wait on a split no broadcast accepted: its button opens it again', () => {
    expect(proposeCoinNotice(1, [record({ broadcastStatus: 'built' })], NOW)).toStrictEqual({
      kind: 'few',
      have: 1,
    })
  })
})
