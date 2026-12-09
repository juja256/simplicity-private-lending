// Which assets the asset registry is asked about before a signer signs. The registry gives a
// PSET the ELIP-0100 contracts of its assets, which Jade shows on its screen; the software signer
// signs without reading them. LWK's `Registry.defaultForNetwork` asks the registry about every
// asset the wallet ever owned, one request each, and every loan's NFTs and carries are issued by
// the app and never registered: each answers 404. So the registry is asked only when one of the
// app's own assets needs it, once per answer below, never because the wallet owns a new NFT.
import type { WalletSignerType } from './types'

/** Signers that sign without reading the PSET's asset metadata. */
const SIGNERS_WITHOUT_ASSET_METADATA: ReadonlySet<WalletSignerType> = new Set(['seed'])

/**
 * The app's assets (`appAssets`) the registry must be asked about before `signerType` signs: those
 * the wallet `owned` that LWK's built-in registry lacks (`isBuiltIn`), lowercased, each once and
 * sorted, so the list also keys the registry kept for the next signing. Empty when the built-in
 * registry has all the PSET can use, as on mainnet, where it holds L-BTC and USDt, or for a
 * signer that does not read asset metadata: then nothing is requested.
 */
export function registryAssetsToFetch({
  signerType,
  appAssets,
  owned,
  isBuiltIn,
}: {
  signerType: WalletSignerType
  appAssets: readonly string[]
  owned: readonly string[]
  isBuiltIn: (assetId: string) => boolean
}): string[] {
  if (SIGNERS_WITHOUT_ASSET_METADATA.has(signerType)) return []
  const ownedIds = new Set(owned.map(assetId => assetId.toLowerCase()))
  const needed = new Set(
    appAssets
      .map(assetId => assetId.toLowerCase())
      .filter(assetId => ownedIds.has(assetId) && !isBuiltIn(assetId)),
  )
  return [...needed].sort()
}
