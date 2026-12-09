// The wallet's side of a private build: coin selection over the wallet's coins with their secrets
// (`WalletTxOut`), and the wallet's receive address. The selection rules of `@/lwk/utxo` apply
// (confirmed coins, the fee reserve), and the picked coins keep their type.
import type { WalletTxOut } from 'lwk_wasm'

import { NETWORK_CONFIG } from '@/constants/network-config'
import {
  estimateFeeBudgetSats,
  isConfirmedWalletUtxo,
  selectAssetUtxos,
  selectFeeUtxos,
} from '@/lwk/utxo'
import { formatFeeReserve } from '@/utils/format'

import type { PrivateFlowDeps } from './deps'

export { walletReceiver } from './receiver'

/** Confirmed coins of `asset` covering `amount`. Throws on an insufficient balance. */
export function selectAssetCoins(
  coins: WalletTxOut[],
  asset: string,
  amount: bigint,
  label: string,
): WalletTxOut[] {
  const picked = selectAssetUtxos(coins, asset, amount, label)
  return coins.filter(coin => picked.includes(coin))
}

/**
 * Confirmed policy-asset coins covering the fee of a transaction whose covenant inputs weigh
 * `weightUnits`, at `feeRate` sat/kvb, and `extraSats` more that the transaction pays out of
 * them. Coins in `exclude` are left out, so every input of the transaction stays distinct. Throws
 * on an insufficient balance.
 */
export function selectFeeCoins(
  coins: WalletTxOut[],
  policyAsset: string,
  weightUnits: number,
  feeRate: number,
  exclude: readonly WalletTxOut[] = [],
  extraSats = 0n,
): WalletTxOut[] {
  const candidates = coins.filter(coin => !exclude.includes(coin))
  const picked = selectFeeUtxos(
    candidates,
    policyAsset,
    estimateFeeBudgetSats(weightUnits, feeRate) + extraSats,
    feeRate,
  )
  return candidates.filter(coin => picked.includes(coin))
}

/**
 * What a creation weighs beyond the wallet's first input, its change and the base transaction:
 * three issuances (the NFTs and the carry token), the two explicit NFT outputs, the marker, the
 * blinded pending offer and the explicit carry supply. Testnet creation 6816e8b1…682d, before the
 * carry token, weighs 12 466 WU with 4 wallet inputs, about 5 300 above that base; the carry's
 * issuance and explicit output add about 700 more.
 */
const CREATION_EXTRA_WEIGHT_UNITS = 7000

/** A creation's fee reserve with `inputs` wallet inputs, at `feeRate` sat/kvb. */
export function creationFeeBudgetSats(inputs: number, feeRate: number): bigint {
  return estimateFeeBudgetSats(CREATION_EXTRA_WEIGHT_UNITS, feeRate, inputs)
}

/** The fewest coins a creation spends: one issues each NFT, and at least one pays the collateral. */
export const CREATION_MIN_COINS = 3

export interface CreationCoins<T> {
  /** Issues the borrower NFT; its outpoint becomes the offer's first input. */
  firstInput: T
  /** Issues the lender NFT. */
  lenderNftCoin: T
  /** Pay the collateral and, with the two coins above, the fee. */
  collateralCoins: T[]
}

/**
 * The coins of a creation, all of the collateral asset, which also pays the fee: the two smallest
 * issue the NFTs, and the largest of the others pay the collateral until they hold it and, with
 * the NFT coins, the fee reserve too. Throws a message for the user if the coins cannot.
 */
export function pickCreationCoins<T>(
  coins: readonly T[],
  valueOf: (coin: T) => bigint,
  collateralAmount: bigint,
  feeRate: number,
): CreationCoins<T> {
  const { symbol } = NETWORK_CONFIG.collateralAsset
  const sorted = coins
    .map(coin => ({ coin, value: valueOf(coin) }))
    .sort((a, b) => (a.value < b.value ? -1 : a.value > b.value ? 1 : 0))
  const [first, second, ...rest] = sorted
  if (first === undefined || second === undefined || rest.length === 0) {
    throw new Error(
      `A proposal needs at least ${CREATION_MIN_COINS} confirmed ${symbol} coins: two issue ` +
        `its tokens, one for you and one for the lender, and the others pay the collateral and ` +
        `the fee. Your wallet has ${sorted.length}. Split your coins first.`,
    )
  }
  const picked: typeof sorted = []
  let collateralIn = 0n
  const covered = () =>
    collateralIn >= collateralAmount &&
    first.value + second.value + collateralIn >=
      collateralAmount + creationFeeBudgetSats(2 + picked.length, feeRate)
  for (const candidate of rest.reverse()) {
    if (picked.length > 0 && covered()) break
    picked.push(candidate)
    collateralIn += candidate.value
  }
  if (!covered()) {
    throw new Error(
      `Your confirmed ${symbol} coins cannot pay this collateral and a fee reserve of ` +
        `${formatFeeReserve(creationFeeBudgetSats(2 + picked.length, feeRate))}: the two ` +
        `smallest issue the proposal's tokens, and the others must hold the collateral.`,
    )
  }
  return {
    firstInput: first.coin,
    lenderNftCoin: second.coin,
    collateralCoins: picked.map(({ coin }) => coin),
  }
}

/**
 * The most collateral `pickCreationCoins` finds `coins` for at `feeRate` sat/kvb, 0 when they
 * cannot pay even the fee, or null below `CREATION_MIN_COINS`, when it refuses any. The two
 * smallest never hold collateral; the largest `k` of the others hold `S_k`, and with the two
 * smallest must cover the collateral and the reserve for `2 + k` inputs. So `k` coins lock at most
 * `min(S_k, first + second + S_k − reserve(2 + k))`, and any amount up to the most over every `k`
 * is picked: its first `k` that covers it is where the picking stops.
 */
export function creationMaxCollateral<T>(
  coins: readonly T[],
  valueOf: (coin: T) => bigint,
  feeRate: number,
): bigint | null {
  if (coins.length < CREATION_MIN_COINS) return null
  const [first, second, ...rest] = coins.map(valueOf).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  if (first === undefined || second === undefined) return null
  let most = 0n
  let held = 0n
  rest.reverse().forEach((coin, index) => {
    held += coin
    const afterFee = first + second + held - creationFeeBudgetSats(3 + index, feeRate)
    const locks = held < afterFee ? held : afterFee
    if (locks > most) most = locks
  })
  return most
}

/**
 * Why `coins` cannot pay `collateral` and a creation's fee at `feeRate` sat/kvb, as
 * `pickCreationCoins` says it, or null when they can.
 */
export function creationCoinsProblem<T>(
  coins: readonly T[],
  valueOf: (coin: T) => bigint,
  collateral: bigint,
  feeRate: number,
): string | null {
  try {
    pickCreationCoins(coins, valueOf, collateral, feeRate)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/**
 * `pickCreationCoins` over the wallet's confirmed coins of the collateral asset. The creation pays
 * its fee from them, so the collateral asset must be the policy asset.
 */
export function selectCreationCoins(
  coins: WalletTxOut[],
  assets: PrivateFlowDeps['assets'],
  collateralAmount: bigint,
  feeRate: number,
): CreationCoins<WalletTxOut> {
  if (assets.collateral !== assets.policy) {
    throw new Error(
      'A private offer pays its fee from the collateral, so it must be the policy asset',
    )
  }
  const collateralCoins = coins.filter(
    coin =>
      isConfirmedWalletUtxo(coin) && coin.unblinded().asset().toString() === assets.collateral,
  )
  return pickCreationCoins(
    collateralCoins,
    coin => coin.unblinded().value(),
    collateralAmount,
    feeRate,
  )
}
