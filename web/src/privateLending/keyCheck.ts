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
      if (state.value.trim() !== '') return state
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
 * fails closed, as a different key.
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
        sendTo: anywayFor !== null && anywayFor.toLowerCase() === expected ? expected : null,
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
