// The rules of a lending key's text, `lk1…`: bech32m of the 32-byte x-only key (see the wasm
// crate's `keys.rs`). The wasm decides what is a valid key; these rules only drop whitespace,
// compare and classify. Keys are compared as x-only hex in full, never by their short form.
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

/** 64 hex characters of either case: how keys were written before `lk1`. */
const HEX_KEY = /^[0-9a-fA-F]{64}$/

/** The x-only key (lowercase hex) and canonical text of `text`, or null if it is not a key. */
function decode(text: string, codec: KeyCodec): { pubkey: string; keyText: string } | null {
  try {
    const pubkey = codec.decodeLendingKey(text)
    return { pubkey, keyText: codec.encodeLendingKey(pubkey) }
  } catch {
    return null
  }
}

/** The key written as 64 hex characters, or null if they are not an x-only key. */
function decodeHex(text: string, codec: KeyCodec): { pubkey: string; keyText: string } | null {
  const pubkey = text.toLowerCase()
  try {
    return { pubkey, keyText: codec.encodeLendingKey(pubkey) }
  } catch {
    return null
  }
}

/** Every whitespace character, line breaks and no-break spaces included. */
const WHITESPACE = /\s/gu

/**
 * Checks a pasted key, after dropping every whitespace character and line break, around it and
 * inside it, as a key copied across a line wrap carries them (bech32m's checksum still refuses a
 * wrong character): its `lk1` text, or the 64 hex characters Profile copied before `lk1` (never
 * the short form). `expectedPubkey` is the
 * directory's key (x-only hex), or null with no directory entry: then a valid key is `valid`,
 * otherwise `match` or `different`. The wallet's own key is `own` whatever else holds.
 */
export function checkPastedKey(
  input: string,
  codec: KeyCodec,
  expectedPubkey: string | null,
  ownPubkey: string | undefined,
): PastedKey {
  const text = input.replace(WHITESPACE, '')
  if (text === '') return { state: 'empty' }
  const key = HEX_KEY.test(text) ? decodeHex(text, codec) : decode(text, codec)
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

/** Reads the route's key. An old link's 64 hex characters (either case) give the text to redirect to. */
export function parseRouteKey(param: string, codec: KeyCodec): RouteKey {
  if (HEX_KEY.test(param)) {
    const key = decodeHex(param, codec)
    return key === null ? { kind: 'invalid' } : { kind: 'legacy-hex', keyText: key.keyText }
  }
  const key = decode(param, codec)
  return key === null ? { kind: 'invalid' } : { kind: 'key', ...key }
}
