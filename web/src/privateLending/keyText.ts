// The rules of a lending key's text, `lk1…`: bech32m of the 32-byte x-only key (see the wasm
// crate's `keys.rs`). The wasm decides what is a valid key; these rules only trim, compare and
// classify. Keys are compared as x-only hex in full, never by their short form.
import type { PrivateLendingWasm } from '@/privateLending/wasm'

/** The two wasm functions the rules need, so tests can pass the real wasm. */
export type KeyCodec = Pick<PrivateLendingWasm, 'encodeLendingKey' | 'decodeLendingKey'>

/** A key's text shortened for recognition only: `lk148wm6…dgp3x`. */
export function shortKeyText(keyText: string): string {
  return `${keyText.slice(0, 8)}…${keyText.slice(-5)}`
}

/** What a pasted key is, against the directory's key and the wallet's own. */
export type PastedKey =
  | { state: 'empty' }
  | { state: 'invalid' }
  | { state: 'own' }
  | { state: 'match'; pubkey: string; keyText: string }
  | { state: 'different'; pubkey: string; keyText: string }
  | { state: 'valid'; pubkey: string; keyText: string }

/** The x-only key (lowercase hex) and canonical text of `text`, or null if it is not a key. */
function decode(text: string, codec: KeyCodec): { pubkey: string; keyText: string } | null {
  try {
    const pubkey = codec.decodeLendingKey(text)
    return { pubkey, keyText: codec.encodeLendingKey(pubkey) }
  } catch {
    return null
  }
}

/**
 * Checks a pasted key, after trimming whitespace and line breaks. `expectedPubkey` is the
 * directory's key (x-only hex), or null with no directory entry: then a valid key is `valid`,
 * otherwise `match` or `different`. The wallet's own key is `own` whatever else holds.
 */
export function checkPastedKey(
  input: string,
  codec: KeyCodec,
  expectedPubkey: string | null,
  ownPubkey: string | undefined,
): PastedKey {
  const text = input.trim()
  if (text === '') return { state: 'empty' }
  const key = decode(text, codec)
  if (key === null) return { state: 'invalid' }
  if (ownPubkey !== undefined && key.pubkey === ownPubkey.toLowerCase()) return { state: 'own' }
  if (expectedPubkey === null) return { state: 'valid', ...key }
  return key.pubkey === expectedPubkey.toLowerCase()
    ? { state: 'match', ...key }
    : { state: 'different', ...key }
}

/** The lender key in `/borrow/:lenderKey`: an `lk1` key, an old 64-hex link, or neither. */
export type RouteKey =
  | { kind: 'key'; pubkey: string; keyText: string }
  | { kind: 'legacy-hex'; keyText: string }
  | { kind: 'invalid' }

const LEGACY_HEX = /^[0-9a-fA-F]{64}$/

/** Reads the route's key. An old link's 64 hex characters (either case) give the text to redirect to. */
export function parseRouteKey(param: string, codec: KeyCodec): RouteKey {
  if (LEGACY_HEX.test(param)) {
    try {
      return { kind: 'legacy-hex', keyText: codec.encodeLendingKey(param.toLowerCase()) }
    } catch {
      return { kind: 'invalid' }
    }
  }
  const key = decode(param, codec)
  return key === null ? { kind: 'invalid' } : { kind: 'key', ...key }
}
