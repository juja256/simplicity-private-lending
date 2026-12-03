// The key check before a proposal (spec 5.4): what the borrower pasted against the directory's key,
// and the one way past an empty field. These rules decide only where a proposal may go;
// `checkPastedKey` decides what the paste is.
import type { PastedKey } from './keyText'

/** `anywayFor`: the directory key "Send to the directory's key anyway" was ticked for, or null. */
export interface KeyCheckInput {
  value: string
  anywayFor: string | null
}

export const initialKeyCheckInput: KeyCheckInput = { value: '', anywayFor: null }

/** What the paste field sends: a new value, or the "anyway" box ticked or cleared. */
export type KeyCheckEvent =
  | { type: 'input'; value: string }
  | { type: 'sendAnyway'; checked: boolean }

/** A `KeyCheckEvent` with the directory key a tick is for, as `useKeyCheck` adds it. */
export type KeyCheckAction =
  | { type: 'input'; value: string }
  | { type: 'sendAnyway'; checked: boolean; expectedPubkey: string }

/** An x-only key as the directory gives it. Anything else, such as a key still loading, is none. */
const X_ONLY_HEX = /^[0-9a-f]{64}$/

function isDirectoryKey(pubkey: string): boolean {
  return X_ONLY_HEX.test(pubkey.toLowerCase())
}

/** The event from the field, with the directory key a tick is for. */
export function toKeyCheckAction(event: KeyCheckEvent, expectedPubkey: string): KeyCheckAction {
  return event.type === 'sendAnyway' ? { ...event, expectedPubkey } : event
}

/** The field and the directory key it was filled in for. */
export interface KeyCheckState {
  forKey: string
  input: KeyCheckInput
}

/**
 * The field for the lender `expectedPubkey`: `state` itself for the same lender, a fresh field for
 * another. `useKeyCheck` stores the result on every render, so a change of lender forgets what
 * was pasted and ticked, also on the way back.
 */
export function keyCheckForLender(
  state: KeyCheckState | null,
  expectedPubkey: string,
): KeyCheckState {
  const forKey = expectedPubkey.toLowerCase()
  return state !== null && state.forKey === forKey ? state : { forKey, input: initialKeyCheckInput }
}

/**
 * Any input clears "anyway": the tick answers an empty field, so it never outlives a paste. It
 * can be set only while the field is empty, and is set for one directory key, so it does not
 * carry over to another lender.
 */
export function keyCheckReducer(state: KeyCheckInput, action: KeyCheckAction): KeyCheckInput {
  switch (action.type) {
    case 'input':
      return { value: action.value, anywayFor: null }
    case 'sendAnyway':
      if (!action.checked) return { ...state, anywayFor: null }
      if (state.value.trim() !== '' || !isDirectoryKey(action.expectedPubkey)) return state
      return { ...state, anywayFor: action.expectedPubkey }
  }
}

export type KeyCheckView =
  | { state: 'empty'; sendTo: string | null }
  | { state: 'match'; sendTo: string }
  | { state: 'different'; sendTo: null; pastedKeyText: string }
  | { state: 'invalid' | 'own'; sendTo: null }

/**
 * What the paste field shows, and where a proposal may go now. `sendTo` is the x-only key
 * (lowercase hex) a proposal may go to now, or null while sending is blocked: a match goes to the
 * pasted key; an empty field goes to the directory's key only with "anyway" ticked for that key;
 * anything else is blocked. A valid key with no directory key to compare cannot arise here and
 * fails closed, as a different key; so does an `expectedPubkey` that is not an x-only key.
 */
export function keyCheckView(
  pasted: PastedKey,
  expectedPubkey: string,
  anywayFor: string | null,
): KeyCheckView {
  const expected = expectedPubkey.toLowerCase()
  switch (pasted.state) {
    case 'empty':
      return {
        state: 'empty',
        sendTo:
          isDirectoryKey(expected) && anywayFor !== null && anywayFor.toLowerCase() === expected
            ? expected
            : null,
      }
    case 'match':
      return { state: 'match', sendTo: pasted.pubkey }
    case 'different':
    case 'valid':
      return { state: 'different', sendTo: null, pastedKeyText: pasted.keyText }
    case 'invalid':
    case 'own':
      return { state: pasted.state, sendTo: null }
  }
}
