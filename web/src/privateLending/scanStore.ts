// The scan store over a key-value store (the app's `PersistentKv`; a `Map` in Node). Each state is
// saved under its network, indexer and lending key (x-only, hex): a synced height means nothing
// to another chain or another indexer's database, and applied there it would skip blocks. States
// saved under the key's fingerprint by earlier builds are not read: the scan starts again. The
// borrower's states, found in its wallet's history, are saved under the network and the key alone
// (`kvBorrowerStore`).
//
// It holds exactly what `ScanState` holds: the synced height and, by creation txid, the role and
// the verification result. Never terms, candidates, nonces or secrets. A stored value that does
// not decode reads as no state, so the next sync starts over from block 0.
import { z as zod } from 'zod'

import type { ScanResult, ScanState, ScanStore } from './scan'

/** The part of `PersistentKv` the store uses. */
export interface ScanKv {
  get(key: string): Uint8Array | undefined
  put(key: string, value: Uint8Array): void
}

/** Where scan states belong: one chain and one indexer. */
export interface ScanScope {
  network: string
  apiBaseUrl: string
}

const STATE_VERSION = 1

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

const roleSchema = zod.enum(['lender', 'borrower'])

const resultSchema = zod.discriminatedUnion('result', [
  zod.object({ role: roleSchema, result: zod.literal('verified') }).strict(),
  zod
    .object({ role: roleSchema, result: zod.literal('invalid'), code: zod.string().min(1) })
    .strict(),
])

const storedStateSchema = zod
  .object({
    version: zod.literal(STATE_VERSION),
    syncedHeight: zod.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable(),
    offers: zod.record(zod.string().regex(/^[0-9a-f]{64}$/), resultSchema),
  })
  .strict()

/** The key of a state: network, indexer API base URL (without trailing slashes), lending key. */
export function scanStoreKey(scope: ScanScope, pubkey: string): string {
  const apiBaseUrl = scope.apiBaseUrl.trim().replace(/\/+$/, '')
  return JSON.stringify([scope.network, apiBaseUrl, pubkey])
}

/** Copies only the fields of `ScanState`, so nothing else a caller attached is ever stored. */
function toStored(state: ScanState) {
  const offers: Record<string, ScanResult> = {}
  for (const [txid, offer] of Object.entries(state.offers)) {
    offers[txid] =
      offer.result === 'verified'
        ? { role: offer.role, result: 'verified' }
        : { role: offer.role, result: 'invalid', code: offer.code }
  }
  return { version: STATE_VERSION, syncedHeight: state.syncedHeight, offers }
}

export function encodeScanState(state: ScanState): Uint8Array {
  return encoder.encode(JSON.stringify(toStored(state)))
}

/** The state of `bytes`, or undefined if they are not a valid stored state. */
export function decodeScanState(bytes: Uint8Array): ScanState | undefined {
  try {
    const parsed = storedStateSchema.safeParse(JSON.parse(decoder.decode(bytes)))
    if (!parsed.success) return undefined
    return { syncedHeight: parsed.data.syncedHeight, offers: parsed.data.offers }
  } catch {
    return undefined
  }
}

/**
 * The key of a borrower's state: network and lending key. The borrower's offers come from its
 * wallet's history, not from an indexer, so no indexer is part of the key.
 */
export function borrowerScanStoreKey(network: string, pubkey: string): string {
  return JSON.stringify([network, 'wallet', pubkey])
}

/** A `ScanStore` of the borrower's states in `kv`, with the lender's codec. */
export function kvBorrowerStore(kv: ScanKv, network: string): ScanStore {
  return {
    async get(pubkey) {
      const bytes = kv.get(borrowerScanStoreKey(network, pubkey))
      return bytes === undefined ? undefined : decodeScanState(bytes)
    },
    async set(pubkey, state) {
      kv.put(borrowerScanStoreKey(network, pubkey), encodeScanState(state))
    },
  }
}

/** A `ScanStore` that keeps each lending key's state in `kv` under `scope`. */
export function kvScanStore(kv: ScanKv, scope: ScanScope): ScanStore {
  return {
    async get(pubkey) {
      const bytes = kv.get(scanStoreKey(scope, pubkey))
      return bytes === undefined ? undefined : decodeScanState(bytes)
    },
    async set(pubkey, state) {
      kv.put(scanStoreKey(scope, pubkey), encodeScanState(state))
    },
  }
}
