// Which assets the asset registry is asked about before a signer signs. The registry gives a
// PSET the ELIP-0100 contracts of its assets, which Jade shows on its screen; the software signer
// signs without reading them. LWK's `Registry.defaultForNetwork` asks the registry about every
// asset the wallet ever owned, one request each, and every loan's NFTs and carries are issued by
// the app and never registered: each answers 404. So the registry is asked only when one of the
// app's own assets needs it, never because the wallet owns a new NFT. A registry that has every
// asset it was asked for is kept until the answer below changes; one that missed an asset (a
// failed request) is used once, and the next signing asks again.
import type { WalletSignerType } from './types'

/** Signers that sign without reading the PSET's asset metadata. */
const SIGNERS_WITHOUT_ASSET_METADATA: ReadonlySet<WalletSignerType> = new Set(['seed'])

/**
 * The app's assets (`appAssets`) the registry must be asked about before `signerType` signs: those
 * the wallet `owned` that LWK's built-in registry lacks (`isBuiltIn`), lowercased, each once and
 * sorted, so the list also keys the registry kept for the next signing. Empty when the built-in
 * registry has all the PSET can use, as on mainnet, where it holds L-BTC and USDt, or for a
 * signer that does not read asset metadata: then nothing is requested. `owned` is null when the
 * wallet's list could not be read (`assetIdsFromValues`): every app asset then counts as owned, so
 * the registry is still asked rather than silently skipped.
 */
export function registryAssetsToFetch({
  signerType,
  appAssets,
  owned,
  isBuiltIn,
}: {
  signerType: WalletSignerType
  appAssets: readonly string[]
  owned: readonly string[] | null
  isBuiltIn: (assetId: string) => boolean
}): string[] {
  if (SIGNERS_WITHOUT_ASSET_METADATA.has(signerType)) return []
  const ownedIds = owned && new Set(owned.map(assetId => assetId.toLowerCase()))
  const needed = new Set(
    appAssets
      .map(assetId => assetId.toLowerCase())
      .filter(assetId => (ownedIds?.has(assetId) ?? true) && !isBuiltIn(assetId)),
  )
  return [...needed].sort()
}

/**
 * The asset ids LWK's `AssetIds.values()` gave, which are hex strings, or null when they are not a
 * list of strings (a later LWK that changed the shape): the caller then asks the registry anyway.
 */
export function assetIdsFromValues(values: unknown): string[] | null {
  if (!Array.isArray(values)) return null
  return values.every((assetId): assetId is string => typeof assetId === 'string') ? values : null
}

/**
 * Whether a registry fetched for `toFetch` is kept for the next signing: only when it `has` every
 * one of them. LWK's `Registry.defaultForNetwork` drops an asset whose request failed and still
 * resolves, so a registry that misses one is used for this signing only, and the next asks again.
 */
export function keepFetchedRegistry({
  toFetch,
  has,
}: {
  toFetch: readonly string[]
  has: (assetId: string) => boolean
}): boolean {
  return toFetch.every(has)
}
