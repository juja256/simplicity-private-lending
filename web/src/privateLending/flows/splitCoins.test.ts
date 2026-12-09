// The coin split, built for real from stand-in coins of a real wallet on the fake chain, as
// `proportionalRelease.test.ts` builds its flows: LWK blinds it here (`'local'`), and the check
// before signing runs on the PSET it returns. Nothing signs the stand-in coins: the wallet's
// `finalize` leaves the PSET as it is. `buildPset` can be made to build something else
// (`tamper`), to show that the check refuses it.
import type { WalletTxOut } from 'lwk_wasm'
import { describe, expect, it, vi } from 'vitest'

import type { BuildPsetParams } from '@/lwk/psetBuilder'
import { lwk } from '@/test/lwk'
import { fakeChain, standIn, txidOf } from '@/test/privateChain'
import { wasm } from '@/test/wasm'

import { AddressCursor } from '../addressCursor'
import type { PrivateFlowDeps } from '../deps'
import { inspectPset } from '../inspectPset'
import { planSplit } from '../splitCoins'
import { buildSplitCoins } from './splitCoins'

const tamper = vi.hoisted(() => ({
  params: undefined as ((params: BuildPsetParams) => BuildPsetParams) | undefined,
}))
vi.mock('@/lwk/psetBuilder', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lwk/psetBuilder')>()
  return {
    ...actual,
    buildPset: (params: BuildPsetParams) => actual.buildPset(tamper.params?.(params) ?? params),
  }
})

const network = lwk.Network.regtestDefault()
const POLICY = network.policyAsset().toString()
const wollet = new lwk.Wollet(
  network,
  new lwk.Signer(
    new lwk.Mnemonic(
      'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
    ),
    network,
  ).wpkhSlip77Descriptor(),
)
const unsigningWollet = new Proxy(wollet, {
  get(target, property) {
    if (property === 'finalize') return (pset: unknown) => pset
    const value: unknown = Reflect.get(target, property)
    return typeof value === 'function' ? value.bind(target) : value
  },
})
const changeScript = (index: number) => wollet.change(index).address().scriptPubkey().toString()
/** A confidential address of another wallet. */
const stranger = new lwk.Wollet(
  network,
  new lwk.Signer(
    new lwk.Mnemonic('legal winner thank year wave sausage worth useful legal winner thank yellow'),
    network,
  ).wpkhSlip77Descriptor(),
)
  .address(0)
  .address()

let coinSeed = 0
/** A policy-asset coin of the wallet, explicit. */
function walletCoin(value: bigint, confirmed = true) {
  coinSeed += 1
  const tx = standIn(
    [`${coinSeed.toString(16).padStart(64, '0')}:0`],
    [{ script: changeScript(30), asset: POLICY, value }],
  )
  const outpoint = `${txidOf(tx)}:0`
  const coin = {
    outpoint: () => new lwk.OutPoint(outpoint),
    unblinded: () => lwk.TxOutSecrets.fromExplicit(lwk.AssetId.fromString(POLICY), value),
    height: () => (confirmed ? 100 : undefined),
  } as unknown as WalletTxOut
  return { coin, tx, outpoint }
}

function splitDeps(coins: ReturnType<typeof walletCoin>[]) {
  const chain = fakeChain(...coins.map(({ tx }) => tx))
  const handedOut: number[] = []
  Object.defineProperty(chain.deps, 'feeRate', { value: 100 })
  Object.assign(chain.deps, {
    wollet: unsigningWollet,
    addresses: new AddressCursor((_, index) => handedOut.push(index)),
    assets: { policy: POLICY, collateral: POLICY, principal: POLICY },
    walletUtxos: () => coins.map(({ coin }) => coin),
  } satisfies Partial<PrivateFlowDeps>)
  return { ...chain, handedOut }
}

describe('buildSplitCoins', () => {
  it('splits the largest confirmed coin into four small coins and the rest, each to a new change address and blinded to it', async () => {
    const largest = walletCoin(100_000n)
    const coins = [walletCoin(3_000n), largest, walletCoin(500_000n, false)]
    const { deps, fetched, handedOut } = splitDeps(coins)

    const built = await buildSplitCoins(deps)

    const { inputs, outputs } = inspectPset(wasm, built.pset.toString())
    expect(inputs.map(input => input.prevout)).toEqual([largest.outpoint])
    expect(fetched).toEqual([txidOf(largest.tx)])
    expect(handedOut).toEqual([0, 1, 2, 3, 4])
    expect(outputs).toHaveLength(6)
    const fee = outputs[5]
    expect(fee).toMatchObject({ script: '', asset: POLICY, blindingKey: null })
    expect(fee.amount).toBeGreaterThan(0n)
    outputs.slice(0, 5).forEach((output, index) => {
      expect(output).toMatchObject({
        script: changeScript(index),
        asset: POLICY,
        amount: index < 4 ? 2_000n : 100_000n - 8_000n - (fee.amount ?? 0n),
        hasBlindValueProof: true,
      })
      expect(output.amountCommitment).not.toBeNull()
    })
    // nothing signed the stand-in coins
    expect(() => built.finalize(built.pset)).toThrow('The split: input 0 is not finalized')
  })

  it('refuses, before it is signed, a PSET that pays an address outside the wallet', async () => {
    const tamperings: ((params: BuildPsetParams) => BuildPsetParams)[] = [
      params => ({
        ...params,
        outputs: [
          ...params.outputs,
          {
            script: stranger.scriptPubkey(),
            amount: 1_000n,
            asset: lwk.AssetId.fromString(POLICY),
            blindingPubkey: stranger.blindingPubkey(),
          },
        ],
      }),
      params => ({ ...params, changeAddress: stranger }),
    ]
    try {
      for (const tampering of tamperings) {
        tamper.params = tampering
        await expect(buildSplitCoins(splitDeps([walletCoin(100_000n)]).deps)).rejects.toThrow(
          'The split pays an address outside your wallet.',
        )
      }
    } finally {
      tamper.params = undefined
    }
  })

  it('builds within the fee and the last coin its plan shows', async () => {
    const coins = [walletCoin(100_000n)]
    const plan = planSplit([100_000n], value => value, 100)
    if (!plan.ok) throw new Error('no plan')

    const built = await buildSplitCoins(splitDeps(coins).deps, plan)

    const { outputs } = inspectPset(wasm, built.pset.toString())
    expect(outputs[5].amount).toBeLessThanOrEqual(plan.feeReserveSats)
    expect(outputs[4].amount).toBeGreaterThanOrEqual(plan.remainderSats)
  })

  it('refuses, before it is signed, a split whose fee is above its plan', async () => {
    tamper.params = params => ({ ...params, feeRateSatPerKvb: params.feeRateSatPerKvb * 100 })
    try {
      await expect(buildSplitCoins(splitDeps([walletCoin(100_000n)]).deps)).rejects.toThrow(
        "The split's fee is above what it showed you.",
      )
    } finally {
      tamper.params = undefined
    }
  })

  it('refuses a split above the fee, or below the last coin, that it showed', async () => {
    const plan = planSplit([100_000n], value => value, 100)
    if (!plan.ok) throw new Error('no plan')
    await expect(
      buildSplitCoins(splitDeps([walletCoin(100_000n)]).deps, { ...plan, feeReserveSats: 1n }),
    ).rejects.toThrow("The split's fee is above what it showed you.")
    await expect(
      buildSplitCoins(splitDeps([walletCoin(100_000n)]).deps, {
        ...plan,
        remainderSats: plan.remainderSats + plan.feeReserveSats + 1n,
      }),
    ).rejects.toThrow("The split's last coin holds less than it showed you.")
  })

  it('refuses, before it is signed, outputs without their blind proofs', async () => {
    tamper.params = params => ({ ...params, blinding: 'none' })
    try {
      await expect(buildSplitCoins(splitDeps([walletCoin(100_000n)]).deps)).rejects.toThrow(
        "The split's output 0 lacks its blind value or asset proof.",
      )
    } finally {
      tamper.params = undefined
    }
  })

  it('refuses without a confirmed coin, before it fetches or takes an address', async () => {
    const { deps, fetched, handedOut } = splitDeps([walletCoin(500_000n, false)])
    await expect(buildSplitCoins(deps)).rejects.toThrow(
      'Your wallet has no confirmed coins to split.',
    )
    expect(fetched).toEqual([])
    expect(handedOut).toEqual([])
  })
})
