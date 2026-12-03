import { describe, expect, it } from 'vitest'

import { initialKeyCheckInput, keyCheckReducer, type KeyCheckView, keyCheckView } from './keyCheck'
import type { PastedKey } from './keyText'

// The view never decodes, so these need only be distinct strings in the shapes keys take.
const KEY_1 = 'a9ddbd65b7c05e2f4317706cd0edd6a139b8b6ad44c0772d9805e87843ae9762'
const TEXT_1 = 'lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x'
const OTHER = 'b'.repeat(64)
const OTHER_TEXT = 'lk1' + 'q'.repeat(58)

describe('keyCheckView', () => {
  const cases: [string, PastedKey, string | null, KeyCheckView][] = [
    ['empty, not ticked', { state: 'empty' }, null, { state: 'empty', sendTo: null }],
    ['empty, ticked for this lender', { state: 'empty' }, KEY_1, { state: 'empty', sendTo: KEY_1 }],
    [
      // `/borrow/:lenderKey` keeps the page when the lender changes.
      'empty, ticked for the previous lender',
      { state: 'empty' },
      OTHER,
      { state: 'empty', sendTo: null },
    ],
    [
      'a match',
      { state: 'match', pubkey: KEY_1, keyText: TEXT_1 },
      null,
      { state: 'match', sendTo: KEY_1 },
    ],
    [
      'a different key, though ticked',
      { state: 'different', pubkey: OTHER, keyText: OTHER_TEXT },
      KEY_1,
      { state: 'different', sendTo: null, pastedKeyText: OTHER_TEXT },
    ],
    [
      // No directory key: cannot arise on this page, so it fails closed.
      'a valid key with nothing to compare',
      { state: 'valid', pubkey: OTHER, keyText: OTHER_TEXT },
      KEY_1,
      { state: 'different', sendTo: null, pastedKeyText: OTHER_TEXT },
    ],
    ['an invalid key', { state: 'invalid' }, KEY_1, { state: 'invalid', sendTo: null }],
    ["the wallet's own key", { state: 'own' }, KEY_1, { state: 'own', sendTo: null }],
  ]

  it.each(cases)('%s', (_name, pasted, anywayFor, expected) => {
    expect(keyCheckView(pasted, KEY_1, anywayFor)).toEqual(expected)
  })

  it('sends to the directory key in lower case', () => {
    expect(keyCheckView({ state: 'empty' }, KEY_1.toUpperCase(), KEY_1.toUpperCase())).toEqual({
      state: 'empty',
      sendTo: KEY_1,
    })
  })
})

describe('keyCheckReducer', () => {
  it('starts empty and unticked', () => {
    expect(initialKeyCheckInput).toEqual({ value: '', anywayFor: null })
  })

  it('an input clears "anyway"', () => {
    const ticked = { value: '', anywayFor: KEY_1 }
    expect(keyCheckReducer(ticked, { type: 'input', value: 'x' })).toEqual({
      value: 'x',
      anywayFor: null,
    })
    expect(keyCheckReducer(ticked, { type: 'input', value: '' })).toEqual({
      value: '',
      anywayFor: null,
    })
  })

  it('"anyway" applies to an empty field only', () => {
    const tick = { type: 'sendAnyway', checked: true, expectedPubkey: KEY_1 } as const
    expect(keyCheckReducer({ value: TEXT_1, anywayFor: null }, tick).anywayFor).toBeNull()

    const ticked = keyCheckReducer({ value: '  ', anywayFor: null }, tick)
    expect(ticked).toEqual({ value: '  ', anywayFor: KEY_1 })
    expect(keyCheckReducer(ticked, { ...tick, checked: false }).anywayFor).toBeNull()
  })
})
