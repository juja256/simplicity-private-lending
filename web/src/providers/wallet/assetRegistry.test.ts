import { describe, expect, it } from 'vitest'

import { registryAssetsToFetch } from './assetRegistry'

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
