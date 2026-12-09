// Choose a lender's rules (spec 6.3): where "Have a key from your lender?" leads with the key
// pasted into it, and the directory's count of the lenders it shows and hides.
import { borrowLenderPath } from '@/constants/routes'
import { checkPastedKey, type KeyCodec } from '@/privateLending/keyText'
import type { TermsPair } from '@/privateLending/lenderTerms'

import type { LendersPending } from './useLenders'

/** Where Continue goes with a pasted key, or what to say under the field instead. */
export type PastedKeyTarget = { kind: 'go'; to: string } | { kind: 'error'; message: string }

/**
 * The proposal page of a pasted key: its `lk1` text (also for 64 hex characters), unmarked, so it
 * opens path 2 of spec 5.4 whether or not the key is in the directory. Nothing pasted, a key that
 * does not decode and the wallet's own key each get their message.
 */
export function pastedKeyTarget(
  input: string,
  codec: KeyCodec,
  ownPubkey: string | undefined,
): PastedKeyTarget {
  const pasted = checkPastedKey(input, codec, null, ownPubkey)
  switch (pasted.state) {
    case 'empty':
      return { kind: 'error', message: 'Paste the key your lender gave you.' }
    case 'invalid':
      return {
        kind: 'error',
        message:
          "That isn't a valid lending key. A character is probably wrong: copy it again from your lender's message.",
      }
    case 'own':
      return { kind: 'error', message: "That key is your own: you can't borrow from yourself." }
    default:
      // Without a directory key to compare, a key that decodes is `valid`.
      return { kind: 'go', to: borrowLenderPath(pasted.keyText) }
  }
}

function lenderCount(count: number): string {
  return `${count} ${count === 1 ? 'lender' : 'lenders'}`
}

/**
 * The line under "Directory": the lenders `shown`, then those `hidden` because their entries did
 * not verify, such as "3 lenders, one more hidden because its terms don't verify". `ownLeftOut`:
 * the wallet's own entry would have been listed, so an empty list has no *other* lender.
 */
export function directoryCount(shown: number, hidden: number, ownLeftOut: boolean): string {
  if (hidden === 0) {
    if (shown > 0) return lenderCount(shown)
    return ownLeftOut ? 'No other lenders yet' : 'No lenders yet'
  }
  const why = `hidden because ${hidden === 1 ? 'its' : 'their'} terms don't verify`
  if (shown === 0) return `${lenderCount(hidden)} ${why}`
  return `${lenderCount(shown)}, ${hidden === 1 ? 'one' : hidden} more ${why}`
}

/**
 * What the directory says when it lists no lender for the pair: "No other lender…" when the
 * wallet's own entry would have been listed (`ownLeftOut`), as the list never shows it.
 */
export function emptyDirectoryText(pair: TermsPair, ownLeftOut: boolean): string {
  const who = ownLeftOut ? 'No other lender' : 'No lender'
  return `${who} has published terms for ${pair.principal.symbol} against ${pair.collateral.symbol} yet.`
}

/** What `useLenders` knows of the directory, the wallet's key and the loan rules. */
export interface LendersPendingInput {
  identityError: Error | null
  wasmError: Error | null
  wasmLoaded: boolean
  /** The directory's query: whether it holds data, and its last error. */
  directory: { loaded: boolean; error: Error | null }
  retryDirectory: () => void
  /** The wallet's own x-only key, lowercase; undefined until derived. */
  ownKey: string | undefined
}

/**
 * Why the lenders are not known yet, or null once they are. The directory failed only while it
 * holds nothing: a refetch that failed (on window focus, or once the list is stale) keeps what was
 * loaded, and the pages keep serving it, so a form, its key check and an open creation dialog stay.
 */
export function lendersPending({
  identityError,
  wasmError,
  wasmLoaded,
  directory,
  retryDirectory,
  ownKey,
}: LendersPendingInput): LendersPending | null {
  if (identityError !== null) return { kind: 'identity-error', error: identityError }
  if (wasmError !== null) return { kind: 'wasm-error', error: wasmError }
  if (!directory.loaded && directory.error !== null) {
    return { kind: 'directory-error', error: directory.error, retry: retryDirectory }
  }
  if (!directory.loaded || ownKey === undefined || !wasmLoaded) return { kind: 'loading' }
  return null
}
