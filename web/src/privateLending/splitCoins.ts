// The rules of a coin split: a transaction from the wallet to itself that turns its largest
// confirmed policy-asset coins into four small coins and one with the rest, so that the wallet
// holds the `CREATION_MIN_COINS` a proposal spends. Pure, so the dialog, Propose's notice and the
// wallet menu read the same plan.
import type { AmountFormat } from '@/areas/amountFormat'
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
 * How long after a split confirms the wallet may still count the coins it spent. The wallet scans
 * again on the block that confirms it, and shortly after while it trails that block
 * (`RescanOnBlock`), but a scan can fail or lag: this bounds the wait.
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

/** A row of the split's dialog, as its details and its transaction summary show it. */
export interface SplitSummaryRow {
  label: string
  value: string
}

/**
 * The rows the split's dialog shows before it is signed: the coins now and after, and the fee.
 * The fee is only known once signed, so the rows give the plan's bounds, which the build checks
 * (`buildSplitCoins`): the fee at most its reserve, and the last coin at least what that leaves.
 * The amounts are written with plain spaces: the rows' view keeps each on one line with its unit.
 */
export function splitSummaryRows(
  plan: SplitPlanOk<unknown>,
  coinsNow: number,
  fmt: AmountFormat,
): SplitSummaryRow[] {
  return [
    {
      label: 'Coins',
      value:
        `${coinsNow} now, ${plan.coinsAfter} after: ${SPLIT_SMALL_COINS} of ` +
        `${fmt.collateral(SPLIT_SMALL_COIN_SATS)} and 1 of at least ${fmt.collateral(plan.remainderSats)}`,
    },
    { label: 'Fee', value: `At most ${fmt.collateral(plan.feeReserveSats)}` },
  ]
}

function isSplit(record: PrivateTxRecord): boolean {
  return record.kind === 'private_split_coins'
}

/**
 * A split no broadcast accepted. One seen confirmed was broadcast, whatever its record says: the
 * tracker marks it broadcast as it reads its confirmations, but it is never offered again.
 */
function isUnsentSplit(record: PrivateTxRecord): boolean {
  return isSplit(record) && record.broadcastStatus === 'built' && !splitConfirmed(record)
}

function isUnsentCreation(record: PrivateTxRecord): boolean {
  return record.kind === 'private_create_offer' && record.broadcastStatus === 'built'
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
 * A split confirmed less than `SPLIT_WALLET_LAG_MS` ago: the wallet may not count its coins yet.
 * Its `updatedAt` stands for when it confirmed: it moves with every status change (confirmed, then
 * finalized), so the window runs from the last.
 */
function splitJustConfirmed(record: PrivateTxRecord, now: number): boolean {
  return splitConfirmed(record) && now - record.updatedAt < SPLIT_WALLET_LAG_MS
}

/**
 * Whether the wallet may start a split: not while another waits to confirm, and not while an
 * unsent proposal holds the coins it would spend.
 */
export function splitAllowed(privateTxs: PrivateTxRecord[]): boolean {
  return !privateTxs.some(record => splitWaiting(record) || isUnsentCreation(record))
}

/**
 * Whether a new split may start now: `splitAllowed`, and no split confirmed so recently that the
 * wallet may still count the coins it spent, which a new plan would spend again.
 */
export function splitCanStart(privateTxs: PrivateTxRecord[], now = Date.now()): boolean {
  return splitAllowed(privateTxs) && !privateTxs.some(record => splitJustConfirmed(record, now))
}

/**
 * The split saved in this browser that no broadcast accepted, its tracking given up or not: it
 * confirms only if broadcast again, and only the split's dialog offers that, or to discard it.
 */
export function unsentSplit(privateTxs: PrivateTxRecord[]): PrivateTxRecord | undefined {
  return privateTxs.find(isUnsentSplit)
}

/**
 * What a "Split coins" button opens, in Propose's notice and in the wallet menu: the dialog on the
 * split no broadcast accepted (`unsent`), to broadcast it again or discard it, never a second
 * split; the dialog on a new split, once one may start (`new`, `splitCanStart`); or nothing
 * (`wait`) while an unsent proposal holds the coins (`proposal`), or while a sent split waits to
 * confirm or for the wallet to count its coins (`split`).
 */
export type SplitOffer =
  | { kind: 'unsent'; record: PrivateTxRecord }
  | { kind: 'new' }
  | { kind: 'wait'; reason: 'proposal' | 'split' }

export function splitOffer(privateTxs: PrivateTxRecord[], now = Date.now()): SplitOffer {
  if (privateTxs.some(isUnsentCreation)) return { kind: 'wait', reason: 'proposal' }
  const unsent = unsentSplit(privateTxs)
  if (unsent !== undefined) return { kind: 'unsent', record: unsent }
  return splitCanStart(privateTxs, now) ? { kind: 'new' } : { kind: 'wait', reason: 'split' }
}

export type CoinNotice = { kind: 'none' } | { kind: 'few'; have: number } | { kind: 'splitting' }

/**
 * What Propose says about the wallet's `confirmedCoins` policy-asset coins: nothing when they are
 * enough for a proposal; that a split is on its way while one waits to confirm, or confirmed less
 * than `SPLIT_WALLET_LAG_MS` ago (the wallet may not count its coins yet); else how few they are.
 */
export function coinNotice(
  confirmedCoins: number,
  privateTxs: PrivateTxRecord[],
  now = Date.now(),
): CoinNotice {
  if (confirmedCoins >= CREATION_MIN_COINS) return { kind: 'none' }
  const splitting = privateTxs.some(
    record => splitWaiting(record) || splitJustConfirmed(record, now),
  )
  return splitting ? { kind: 'splitting' } : { kind: 'few', have: confirmedCoins }
}

/**
 * Propose's notice: `coinNotice`, except that a split no broadcast accepted shows as `few`, not
 * as on its way: it never confirms unless broadcast again, which the notice's button offers
 * (`splitOffer`).
 */
export function proposeCoinNotice(
  confirmedCoins: number,
  privateTxs: PrivateTxRecord[],
  now = Date.now(),
): CoinNotice {
  const notice = coinNotice(confirmedCoins, privateTxs, now)
  return notice.kind === 'splitting' && unsentSplit(privateTxs) !== undefined
    ? { kind: 'few', have: confirmedCoins }
    : notice
}
