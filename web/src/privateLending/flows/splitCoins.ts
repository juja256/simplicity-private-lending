// The coin split (battle test F1): one transaction from the wallet to itself that turns its
// largest confirmed policy-asset coins into four small coins and one with the rest, so that the
// wallet holds the coins a proposal spends (`planSplit`):
//   inputs   the planned wallet coins, largest first;
//   outputs  0–3 a small coin each, 4 the rest (the PSET's change), each to a new address of the
//            wallet's change chain and blinded to it; 5 the fee.
// Blinded here (`'local'`), as seed and Jade transactions are, with the wallet's details, so Jade
// shows the outputs as the wallet's. Before it is returned for signing, the PSET is checked to
// spend exactly the planned coins and to pay only the five addresses, apart from its fee.
import { buildPset } from '@/lwk/psetBuilder'
import type { UpdatedPset } from '@/lwk/updatedPset'
import { isConfirmedWalletUtxo } from '@/lwk/utxo'

import type { PrivateFlowDeps } from '../deps'
import { inspectPset } from '../inspectPset'
import { checkSplitOutputs, type SplitOutputFact } from '../splitCheck'
import {
  planSplit,
  SPLIT_MIN_REMAINDER_SATS,
  SPLIT_SMALL_COIN_SATS,
  SPLIT_SMALL_COINS,
  type SplitPlan,
  type SplitPlanOk,
} from '../splitCoins'
import {
  assertAllInputsFinalized,
  assertSpendLayout,
  type ExpectedOutput,
  fetchPrevoutTxs,
  outpointOf,
  prevoutsOf,
  walletCoinInput,
} from './shared'

export interface SplitSummary {
  /** The wallet's confirmed policy-asset coins once the split confirms. */
  coinsAfter: number
  /** The fee the split pays: the only value that leaves the wallet. */
  feeSats: bigint
}

/**
 * What the split's dialog showed before it was confirmed: the most the fee may be, and the least
 * the last coin (the rest) may hold.
 */
export type SplitShown = Pick<SplitPlanOk<unknown>, 'feeReserveSats' | 'remainderSats'>

/** Why no split is built, by the plan's reason. */
const SPLIT_REFUSALS: Record<Extract<SplitPlan<unknown>, { ok: false }>['reason'], string> = {
  'no-coins': 'Your wallet has no confirmed coins to split.',
  'too-small':
    'Your confirmed balance is too small to split: it must cover four small coins, the fee and ' +
    'a remainder.',
  'no-fee-rate': 'The fee rate has not loaded yet. Try again in a moment.',
}

/**
 * Builds the split of the wallet's confirmed policy-asset coins (`deps.walletUtxos()`), blinded
 * and ready to sign. Throws, before anything is signed, unless the PSET spends exactly the planned
 * coins, pays every output but the fee to one of the five new change addresses, blinded to it with
 * its proofs, and sends nothing out of the wallet but the fee; and unless its fee is at most the
 * plan's reserve and what `shown` showed, and its last coin at least what `shown` showed: the
 * dialog plans from the coins and the fee rate it read, which may have moved since. `finalize`
 * finalizes the wallet inputs.
 */
export async function buildSplitCoins(
  deps: PrivateFlowDeps,
  shown?: SplitShown,
): Promise<UpdatedPset<SplitSummary>> {
  const { lwk } = deps
  const policy = deps.assets.policy
  const coins = deps
    .walletUtxos()
    .filter(coin => isConfirmedWalletUtxo(coin) && coin.unblinded().asset().toString() === policy)
  const plan = planSplit(coins, coin => coin.unblinded().value(), deps.feeRate)
  if (!plan.ok) throw new Error(SPLIT_REFUSALS[plan.reason])
  const outpoints = plan.inputs.map(outpointOf)
  // read here: the build consumes the inputs' secrets
  const inputsTotal = plan.inputs.reduce((total, coin) => total + coin.unblinded().value(), 0n)
  const prevoutTxs = await fetchPrevoutTxs(deps, outpoints)
  const prevouts = prevoutsOf(prevoutTxs, outpoints)

  // Taken after the fetch, so that a failed one hands out no address.
  const addresses = deps.addresses.nextChange(deps.wollet, SPLIT_SMALL_COINS + 1)
  if (!addresses.every(address => address.isBlinded())) {
    throw new Error('The split needs confidential addresses of your wallet.')
  }
  const smallCoinAddresses = addresses.slice(0, SPLIT_SMALL_COINS)
  const changeAddress = addresses[SPLIT_SMALL_COINS]
  const ownScripts = new Set(addresses.map(address => address.scriptPubkey().toString()))

  const policyAsset = lwk.AssetId.fromString(policy)
  const { pset } = buildPset({
    network: deps.network,
    inputs: plan.inputs.map((coin, index) => walletCoinInput(deps, coin, prevouts[index])),
    outputs: smallCoinAddresses.map(address => ({
      script: address.scriptPubkey(),
      amount: SPLIT_SMALL_COIN_SATS,
      asset: policyAsset,
      blindingPubkey: address.blindingPubkey(),
    })),
    changeAddress,
    feeRateSatPerKvb: deps.feeRate,
    blinding: 'local',
  })
  pset.addDetails(deps.wollet)

  // The check before signing, on the PSET returned for signing. Blinded outputs keep the explicit
  // asset and amount the builder gave them.
  const facts = inspectPset(deps.wasm, pset.toString()).outputs.map(
    (output, index): SplitOutputFact => {
      if (output.asset === null || output.amount === null) {
        throw new Error(`The split's output ${index} shows no asset or amount to check`)
      }
      return {
        scriptHex: output.script,
        asset: output.asset,
        amount: output.amount,
        isFee: output.script === '',
        blindProofs: output.hasBlindValueProof && output.hasBlindAssetProof,
      }
    },
  )
  checkSplitOutputs(facts, ownScripts, inputsTotal, policy)
  const feeSats = facts.reduce((total, fact) => (fact.isFee ? total + fact.amount : total), 0n)
  const remainder = inputsTotal - BigInt(SPLIT_SMALL_COINS) * SPLIT_SMALL_COIN_SATS - feeSats
  // The dialog shows the fee as at most the reserve, and the rest as at least what is left.
  if (feeSats > plan.feeReserveSats || (shown !== undefined && feeSats > shown.feeReserveSats)) {
    throw new Error("The split's fee is above what it showed you.")
  }
  if (shown !== undefined && remainder < shown.remainderSats) {
    throw new Error("The split's last coin holds less than it showed you.")
  }
  if (remainder < SPLIT_MIN_REMAINDER_SATS) {
    throw new Error('The fee leaves too little for the last coin of the split')
  }
  // The layout: exactly the planned coins, no issuance, each small coin and the rest at its
  // address and blinded to it, then the fee.
  const fresh = (address: (typeof addresses)[number], amount: bigint): ExpectedOutput => ({
    script: address.scriptPubkey().toString(),
    asset: policy,
    amount,
    blinding: { kind: 'fresh', receiver: address },
  })
  assertSpendLayout(
    deps,
    pset,
    {
      inputs: outpoints,
      outputs: [
        ...smallCoinAddresses.map(address => fresh(address, SPLIT_SMALL_COIN_SATS)),
        fresh(changeAddress, remainder),
      ],
      restrictedAssets: [],
      restrictedScripts: [],
      policyAsset: policy,
    },
    true,
    'Split',
  )
  const builtTxid = new lwk.Pset(pset.toString()).extractTx().txid().toString()

  // Sign (by the caller), then finalize the wallet inputs.
  return {
    pset,
    finalize: signedPset => {
      const finalizedTx = deps.wollet.finalize(signedPset).extractTx()
      if (finalizedTx.txid().toString() !== builtTxid) {
        throw new Error('The signed split is not the transaction that was built')
      }
      assertAllInputsFinalized(finalizedTx, 'The split')
      return { finalizedTx, summary: { coinsAfter: plan.coinsAfter, feeSats } }
    },
  }
}
