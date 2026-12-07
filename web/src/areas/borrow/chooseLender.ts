// Choose a lender's rules (spec 6.3): where "Have a key from your lender?" leads with the key
// pasted into it, and the directory's count of the lenders it shows and hides.
import { borrowLenderPath } from '@/constants/routes'
import { checkPastedKey, type KeyCodec } from '@/privateLending/keyText'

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
 * not verify, such as "3 lenders, one more hidden because its terms don't verify".
 */
export function directoryCount(shown: number, hidden: number): string {
  if (hidden === 0) return shown === 0 ? 'No lenders yet' : lenderCount(shown)
  const why = `hidden because ${hidden === 1 ? 'its' : 'their'} terms don't verify`
  if (shown === 0) return `${lenderCount(hidden)} ${why}`
  return `${lenderCount(shown)}, ${hidden === 1 ? 'one' : hidden} more ${why}`
}
