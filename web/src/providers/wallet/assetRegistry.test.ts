import { describe, expect, it } from 'vitest'

import { assetIdsFromValues, keepFetchedRegistry, registryAssetsToFetch } from './assetRegistry'

/** The policy asset: LWK's built-in registry knows it, as it knows mainnet USDt. */
const POLICY = 'aa'.repeat(32)
/** A principal the built-in registry lacks, as testnet's TEST. */
const TEST = 'bb'.repeat(32)
/** A loan's NFT and carry: issued by the app, never in any registry. */
const NFT = 'cc'.repeat(32)
const CARRY = 'dd'.repeat(32)

const APP_ASSETS = [POLICY, TEST]
const isBuiltIn = (assetId: string) => assetId === POLICY

describe('registryAssetsToFetch', () => {
  it('asks Jade about the app assets it owns that the built-in registry lacks', () => {
    expect(
      registryAssetsToFetch({
        signerType: 'jade',
        appAssets: APP_ASSETS,
        owned: [POLICY, NFT, TEST, CARRY],
        isBuiltIn,
      }),
    ).toEqual([TEST])
  })

  it('never names an asset the app issued, so a new NFT asks nothing again', () => {
    const before = registryAssetsToFetch({
      signerType: 'jade',
      appAssets: APP_ASSETS,
      owned: [POLICY, TEST],
      isBuiltIn,
    })
    const after = registryAssetsToFetch({
      signerType: 'jade',
      appAssets: APP_ASSETS,
      owned: [POLICY, TEST, NFT, CARRY],
      isBuiltIn,
    })
    expect(after).toEqual(before)
  })

  it('asks nothing when the built-in registry has every app asset the wallet owns, as on mainnet', () => {
    expect(
      registryAssetsToFetch({
        signerType: 'jade',
        appAssets: APP_ASSETS,
        owned: [POLICY, NFT],
        isBuiltIn: assetId => assetId === POLICY || assetId === TEST,
      }),
    ).toEqual([])
  })

  it('asks nothing about an app asset the wallet has never owned', () => {
    expect(
      registryAssetsToFetch({
        signerType: 'jade',
        appAssets: APP_ASSETS,
        owned: [POLICY, NFT, CARRY],
        isBuiltIn,
      }),
    ).toEqual([])
  })

  it('asks nothing for the seed signer, which signs without reading asset metadata', () => {
    expect(
      registryAssetsToFetch({
        signerType: 'seed',
        appAssets: APP_ASSETS,
        owned: [POLICY, TEST, NFT, CARRY],
        isBuiltIn,
      }),
    ).toEqual([])
  })

  it('compares asset ids in any case and names each once, sorted', () => {
    const OTHER = '11'.repeat(32)
    expect(
      registryAssetsToFetch({
        signerType: 'jade',
        appAssets: [TEST, OTHER, TEST.toUpperCase()],
        owned: [OTHER.toUpperCase(), TEST],
        isBuiltIn,
      }),
    ).toEqual([OTHER, TEST])
  })
})

describe("registryAssetsToFetch, when the wallet's list could not be read", () => {
  it('asks Jade about every app asset the built-in registry lacks, rather than nothing', () => {
    expect(
      registryAssetsToFetch({ signerType: 'jade', appAssets: APP_ASSETS, owned: null, isBuiltIn }),
    ).toEqual([TEST])
  })

  it('still asks nothing for the seed signer', () => {
    expect(
      registryAssetsToFetch({ signerType: 'seed', appAssets: APP_ASSETS, owned: null, isBuiltIn }),
    ).toEqual([])
  })

  it('still asks nothing when the built-in registry has every app asset, as on mainnet', () => {
    expect(
      registryAssetsToFetch({
        signerType: 'jade',
        appAssets: APP_ASSETS,
        owned: null,
        isBuiltIn: assetId => assetId === POLICY || assetId === TEST,
      }),
    ).toEqual([])
  })
})

describe('assetIdsFromValues', () => {
  it('reads the ids LWK gives as hex strings', () => {
    expect(assetIdsFromValues([POLICY, TEST, NFT])).toEqual([POLICY, TEST, NFT])
    expect(assetIdsFromValues([])).toEqual([])
  })

  it('reads nothing when an id is not a string, so the caller asks the registry anyway', () => {
    expect(assetIdsFromValues([POLICY, { hex: TEST }])).toBeNull()
    expect(assetIdsFromValues([POLICY, 1n])).toBeNull()
    expect(assetIdsFromValues([POLICY, undefined])).toBeNull()
  })

  it('reads nothing when the ids are not a list', () => {
    expect(assetIdsFromValues(new Set([POLICY, TEST]))).toBeNull()
    expect(assetIdsFromValues(`${POLICY},${TEST}`)).toBeNull()
    expect(assetIdsFromValues(undefined)).toBeNull()
    expect(assetIdsFromValues({ 0: POLICY, length: 1 })).toBeNull()
  })
})

describe('keepFetchedRegistry', () => {
  it('keeps a fetched registry that has every asset it was fetched for', () => {
    expect(keepFetchedRegistry({ toFetch: [TEST], has: assetId => assetId === TEST })).toBe(true)
  })

  it('does not keep one that missed an asset, so the next signing asks again', () => {
    // LWK drops an asset whose request failed and still resolves, so this is how a failure shows.
    expect(keepFetchedRegistry({ toFetch: [TEST], has: () => false })).toBe(false)
    expect(keepFetchedRegistry({ toFetch: [NFT, TEST], has: assetId => assetId === NFT })).toBe(
      false,
    )
  })

  it('keeps the built-in registry, which was fetched for nothing', () => {
    expect(keepFetchedRegistry({ toFetch: [], has: () => false })).toBe(true)
  })
})
