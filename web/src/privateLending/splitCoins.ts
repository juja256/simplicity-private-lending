// The rules of a coin split: a transaction from the wallet to itself that turns its largest
// confirmed policy-asset coins into four small coins and one with the rest, so that the wallet
// holds the `CREATION_MIN_COINS` a proposal spends. Pure, so the dialog, Propose's notice and the
// wallet menu read the same plan.
import { estimateFeeBudgetSats } from '@/lwk/weights'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'

import { CONFIDENTIAL_OUTPUT_WEIGHT_UNITS } from './repayWeights'
import { CREATION_MIN_COINS } from './wallet'

/** The small coins a split makes: two issue a proposal's tokens, and two are left for the next. */
export const SPLIT_SMALL_COINS = 4
export const SPLIT_SMALL_COIN_SATS = 2_000n
/** The least the split's last coin (its change) may hold. */
export const SPLIT_MIN_REMAINDER_SATS = 2_000n
/**
 * What a split weighs beyond what `estimateFeeBudgetSats` adds for the wallet's first input, its
 * change output and the base transaction: the four small coins' confidential outputs.
 */
export const SPLIT_EXTRA_WEIGHT_UNITS = SPLIT_SMALL_COINS * CONFIDENTIAL_OUTPUT_WEIGHT_UNITS

/**
 * How long after a split confirms the wallet may still count the coins it spent: the wallet's
 * scan lags the block by a minute or two.
 */
export const SPLIT_WALLET_LAG_MS = 5 * 60_000

export type SplitPlan<T> =
  | {
      ok: true
      /** The coins the split spends, largest first. */
      inputs: T[]
      /** The fee the plan sets aside; the transaction's own fee is at most this. */
      feeReserveSats: bigint
      /** What the last coin holds at least: the inputs less the small coins and the reserve. */
      remainderSats: bigint
      /** The wallet's confirmed coins once the split confirms. */
      coinsAfter: number
    }
  | {
      ok: false
      reason: 'no-coins' | 'too-small' | 'no-fee-rate'
      /** With `too-small`: the sats the wallet's coins are short by. */
      needSats?: bigint
    }

export type SplitPlanOk<T> = Extract<SplitPlan<T>, { ok: true }>

/** What a split of `inputs` coins needs them to hold: the small coins, the reserve, the rest. */
function neededSats(inputs: number, feeRate: number): bigint {
  return (
    BigInt(SPLIT_SMALL_COINS) * SPLIT_SMALL_COIN_SATS +
    estimateFeeBudgetSats(SPLIT_EXTRA_WEIGHT_UNITS, feeRate, inputs) +
    SPLIT_MIN_REMAINDER_SATS
  )
}

/**
 * The split of the wallet's confirmed policy-asset `coins` at `feeRate` sat/kvb: the largest
 * first, as few as cover the four small coins, the fee reserve (which grows with each input) and
 * a remainder of at least `SPLIT_MIN_REMAINDER_SATS`.
 */
export function planSplit<T>(
  coins: readonly T[],
  valueOf: (coin: T) => bigint,
  feeRate: number,
): SplitPlan<T> {
  if (coins.length === 0) return { ok: false, reason: 'no-coins' }
  if (!(feeRate > 0)) return { ok: false, reason: 'no-fee-rate' }

  const largestFirst = [...coins].sort((a, b) => {
    const [va, vb] = [valueOf(a), valueOf(b)]
    return va > vb ? -1 : va < vb ? 1 : 0
  })
  const inputs: T[] = []
  let total = 0n
  for (const coin of largestFirst) {
    inputs.push(coin)
    total += valueOf(coin)
    if (total >= neededSats(inputs.length, feeRate)) {
      const feeReserveSats = estimateFeeBudgetSats(SPLIT_EXTRA_WEIGHT_UNITS, feeRate, inputs.length)
      return {
        ok: true,
        inputs,
        feeReserveSats,
        remainderSats: total - BigInt(SPLIT_SMALL_COINS) * SPLIT_SMALL_COIN_SATS - feeReserveSats,
        coinsAfter: coins.length - inputs.length + SPLIT_SMALL_COINS + 1,
      }
    }
  }
  return { ok: false, reason: 'too-small', needSats: neededSats(inputs.length, feeRate) - total }
}

function isSplit(record: PrivateTxRecord): boolean {
  return record.kind === 'private_split_coins'
}

/**
 * A split saved and not yet confirmed, sent or not. A split whose tracking gave up (`failed`, a
 * day after it was saved) no longer holds: the sweep never removes such a record, and it must not
 * keep the wallet from splitting for good.
 */
function splitWaiting(record: PrivateTxRecord): boolean {
  return isSplit(record) && record.confirmationStatus === 'processing'
}

function splitConfirmed(record: PrivateTxRecord): boolean {
  return (
    isSplit(record) &&
    (record.confirmationStatus === 'confirmed' || record.confirmationStatus === 'finalized')
  )
}

/**
 * Whether the wallet may start a split: not while another waits to confirm, and not while an
 * unsent proposal holds the coins it would spend.
 */
export function splitAllowed(privateTxs: PrivateTxRecord[]): boolean {
  return !privateTxs.some(
    record =>
      splitWaiting(record) ||
      (record.kind === 'private_create_offer' && record.broadcastStatus === 'built'),
  )
}

export type CoinNotice = { kind: 'none' } | { kind: 'few'; have: number } | { kind: 'splitting' }

/**
 * What Propose says about the wallet's `confirmedCoins` policy-asset coins: nothing when they are
 * enough for a proposal; that a split is on its way while one waits to confirm, or confirmed less
 * than `SPLIT_WALLET_LAG_MS` ago (the wallet may not count its coins yet); else how few they are.
 * A split's `updatedAt` stands for when it confirmed: it moves with every status change
 * (confirmed, then finalized), so the window runs from the last.
 */
export function coinNotice(
  confirmedCoins: number,
  privateTxs: PrivateTxRecord[],
  now = Date.now(),
): CoinNotice {
  if (confirmedCoins >= CREATION_MIN_COINS) return { kind: 'none' }
  const splitting = privateTxs.some(
    record =>
      splitWaiting(record) ||
      (splitConfirmed(record) && now - record.updatedAt < SPLIT_WALLET_LAG_MS),
  )
  return splitting ? { kind: 'splitting' } : { kind: 'few', have: confirmedCoins }
}
