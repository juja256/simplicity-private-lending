import type { WalletTxOut, Wollet } from 'lwk_wasm'
import { describe, expect, it } from 'vitest'

import { lwk } from '@/test/lwk'
import { creationTxid, fakeChain, fixture, installmentHex, keys, txidOf } from '@/test/privateChain'
import { wasm } from '@/test/wasm'

import type { PrivateFlowDeps } from './deps'
import { borrowerScanStoreKey, kvBorrowerStore, type ScanKv } from './scanStore'
import { syncBorrowerOffers, type WalletCreation, walletCreations } from './walletOffers'

const NETWORK = 'regtest'
const CREATION: WalletCreation = { txid: creationTxid, hex: fixture.creation_tx, height: 100 }

function memoryKv(): ScanKv & { keys(): string[] } {
  const entries = new Map<string, Uint8Array>()
  return {
    get: key => entries.get(key),
    put: (key, value) => void entries.set(key, value),
    keys: () => [...entries.keys()],
  }
}

/** A wallet transaction as LWK lists it: `paysOutput0` says whether output 0 is the wallet's. */
function walletTx(hex: string, height: number | undefined, paysOutput0: boolean) {
  const outputs = lwk.Transaction.fromString(hex).outputs.length
  return {
    tx: () => lwk.Transaction.fromString(hex),
    txid: () => lwk.Transaction.fromString(hex).txid(),
    height: () => height,
    outputs: () =>
      Array.from({ length: outputs }, (_, vout) => ({
        get: () =>
          vout === 0 && paysOutput0 ? ({ free: () => {} } as unknown as WalletTxOut) : undefined,
        free: () => {},
      })),
    free: () => {},
  }
}

/**
 * `deps` with `overrides`, read through the prototype: a spread would evaluate `fakeChain`'s
 * `feeRate`, which throws by design.
 */
function withDeps(deps: PrivateFlowDeps, overrides: Partial<PrivateFlowDeps>): PrivateFlowDeps {
  return Object.assign(Object.create(deps) as PrivateFlowDeps, overrides)
}

/** `deps` whose wasm counts the borrower's openings. */
function countingOpens(deps: PrivateFlowDeps): { deps: PrivateFlowDeps; opens: () => number } {
  let opens = 0
  const counted = withDeps(deps, {
    wasm: {
      ...wasm,
      openCreationAsBorrower: (...args: Parameters<typeof wasm.openCreationAsBorrower>) => {
        opens += 1
        return wasm.openCreationAsBorrower(...args)
      },
    },
  })
  return { deps: counted, opens: () => opens }
}

describe('walletCreations', () => {
  it('keeps confirmed transactions paying output 0 to the wallet', () => {
    const wollet = {
      transactions: () => [
        walletTx(fixture.creation_tx, 100, true),
        walletTx(fixture.other_offer.creation_tx, undefined, true),
        walletTx(installmentHex, 102, false),
      ],
    } as unknown as Pick<Wollet, 'transactions'>

    expect(walletCreations(wollet)).toEqual([
      { txid: creationTxid, hex: fixture.creation_tx.toLowerCase(), height: 100 },
    ])
  })
})

describe('syncBorrowerOffers', () => {
  it('verifies the fixture creation for its borrower', async () => {
    const kv = memoryKv()

    const state = await syncBorrowerOffers(
      fakeChain().deps,
      keys.borrower,
      [CREATION],
      kvBorrowerStore(kv, NETWORK),
    )

    expect(state.offers).toEqual({ [creationTxid]: { role: 'borrower', result: 'verified' } })
    expect(state.syncedHeight).toBe(100)
    expect(kv.keys()).toEqual([borrowerScanStoreKey(NETWORK, keys.borrower.xOnlyPublicKey())])
  })

  it("stores nothing for another key's creation", async () => {
    const { deps, opens } = countingOpens(fakeChain().deps)

    const state = await syncBorrowerOffers(
      deps,
      keys.lender,
      [CREATION],
      kvBorrowerStore(memoryKv(), NETWORK),
    )

    expect(state.offers).toEqual({})
    expect(opens()).toBe(0)
  })

  it('opens a creation once', async () => {
    const { deps, opens } = countingOpens(fakeChain().deps)
    const store = kvBorrowerStore(memoryKv(), NETWORK)

    await syncBorrowerOffers(deps, keys.borrower, [CREATION], store)
    expect(opens()).toBe(1)
    await syncBorrowerOffers(deps, keys.borrower, [CREATION], store)
    expect(opens()).toBe(1)
  })

  it('a creation found in a later sync is listed then', async () => {
    const store = kvBorrowerStore(memoryKv(), NETWORK)
    const { deps } = fakeChain()

    const before = await syncBorrowerOffers(deps, keys.borrower, [], store)
    expect(before).toEqual({ syncedHeight: null, offers: {} })

    const after = await syncBorrowerOffers(deps, keys.borrower, [CREATION], store)
    expect(after.offers).toEqual({ [creationTxid]: { role: 'borrower', result: 'verified' } })
  })

  it('never fetches', async () => {
    const deps = withDeps(fakeChain().deps, {
      fetchTx: async () => {
        throw new Error('fetched')
      },
    })

    const state = await syncBorrowerOffers(
      deps,
      keys.borrower,
      [CREATION],
      kvBorrowerStore(memoryKv(), NETWORK),
    )

    expect(state.offers[creationTxid]).toEqual({ role: 'borrower', result: 'verified' })
    expect(txidOf(CREATION.hex)).toBe(creationTxid)
  })
})
