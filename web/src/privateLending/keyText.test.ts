import { describe, expect, it } from 'vitest'

import { borrowLenderPath } from '@/constants/routes'
import { wasm } from '@/test/wasm'

import { checkPastedKey, type KeyCodec, parseRouteKey, shortKeyText } from './keyText'

// The lending key of the master blinding key [1; 32], as the wasm crate's tests pin it.
const KEY_1 = 'a9ddbd65b7c05e2f4317706cd0edd6a139b8b6ad44c0772d9805e87843ae9762'
const TEXT_1 = 'lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x'
const OTHER = wasm.LendingKey.fromMasterBlindingKey('02'.repeat(32)).keyText()

const codec: KeyCodec = wasm

describe('shortKeyText', () => {
  it('keeps the first 8 and the last 5 characters', () => {
    expect(shortKeyText(TEXT_1)).toBe('lk148wm6…dgp3x')
  })
})

describe('checkPastedKey', () => {
  it('is empty for nothing or only whitespace', () => {
    expect(checkPastedKey('', codec, KEY_1, undefined)).toEqual({ state: 'empty' })
    expect(checkPastedKey('   ', codec, KEY_1, undefined)).toEqual({ state: 'empty' })
  })

  it('trims whitespace and a line break around a pasted key', () => {
    expect(checkPastedKey('  ' + TEXT_1 + '\n', codec, KEY_1, undefined)).toEqual({
      state: 'match',
      pubkey: KEY_1,
      keyText: TEXT_1,
    })
  })

  it('drops whitespace and line breaks inside a pasted key, as a copy across a line wrap leaves', () => {
    // F10: a space, a line break of either kind, a tab, a no-break space, and several at once.
    const at = 20
    const split = (sep: string) => TEXT_1.slice(0, at) + sep + TEXT_1.slice(at)
    for (const sep of [' ', '\n', '\r\n', '\t', '\u00a0', ' \r\n  ']) {
      expect(checkPastedKey(split(sep), codec, KEY_1, undefined), JSON.stringify(sep)).toEqual({
        state: 'match',
        pubkey: KEY_1,
        keyText: TEXT_1,
      })
    }
    expect(checkPastedKey(TEXT_1.match(/.{1,8}/g)!.join(' '), codec, KEY_1, undefined)).toEqual({
      state: 'match',
      pubkey: KEY_1,
      keyText: TEXT_1,
    })
  })

  it('drops whitespace inside the 64 hex characters too', () => {
    expect(
      checkPastedKey(`${KEY_1.slice(0, 32)}\n${KEY_1.slice(32)}`, codec, KEY_1, undefined),
    ).toEqual({ state: 'match', pubkey: KEY_1, keyText: TEXT_1 })
  })

  it('still refuses a changed character in a key split by whitespace', () => {
    const changed = TEXT_1.slice(0, -1) + 'y'
    expect(
      checkPastedKey(`${changed.slice(0, 20)} ${changed.slice(20)}`, codec, KEY_1, undefined),
    ).toEqual({ state: 'invalid' })
  })

  it('takes an all-uppercase key and gives its text in lower case', () => {
    expect(checkPastedKey(TEXT_1.toUpperCase(), codec, KEY_1, undefined)).toEqual({
      state: 'match',
      pubkey: KEY_1,
      keyText: TEXT_1,
    })
  })

  it('reports a different valid key', () => {
    expect(checkPastedKey(OTHER, codec, KEY_1, undefined)).toMatchObject({
      state: 'different',
      keyText: OTHER,
    })
  })

  it('reports a valid key when there is no directory key to compare', () => {
    expect(checkPastedKey(TEXT_1, codec, null, undefined)).toEqual({
      state: 'valid',
      pubkey: KEY_1,
      keyText: TEXT_1,
    })
  })

  it("reports the wallet's own key before a match", () => {
    expect(checkPastedKey(TEXT_1, codec, KEY_1, KEY_1)).toEqual({ state: 'own' })
    expect(checkPastedKey(TEXT_1, codec, null, KEY_1)).toEqual({ state: 'own' })
  })

  it('takes the 64 hex characters Profile copied before lk1', () => {
    for (const input of [KEY_1, KEY_1.toUpperCase()]) {
      expect(checkPastedKey(input, codec, KEY_1, undefined)).toEqual({
        state: 'match',
        pubkey: KEY_1,
        keyText: TEXT_1,
      })
    }
  })

  it('refuses hex that is not an x-only key, and a short form', () => {
    for (const input of ['00'.repeat(32), KEY_1.slice(1), shortKeyText(TEXT_1)]) {
      expect(checkPastedKey(input, codec, KEY_1, undefined), input).toEqual({ state: 'invalid' })
    }
  })

  it('reports a Liquid address, a changed character and mixed case as invalid', () => {
    const cases = [
      'tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z0z676mna6kdq',
      TEXT_1.slice(0, -1) + 'y',
      'lk148WM6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x',
    ]
    for (const input of cases) {
      expect(checkPastedKey(input, codec, KEY_1, undefined)).toEqual({ state: 'invalid' })
    }
  })
})

describe('parseRouteKey', () => {
  it('takes an lk1 key', () => {
    expect(parseRouteKey(TEXT_1, codec)).toEqual({ kind: 'key', pubkey: KEY_1, keyText: TEXT_1 })
  })

  it('turns 64 hex characters of either case into the lk1 text to redirect to', () => {
    expect(parseRouteKey(KEY_1.toUpperCase(), codec)).toEqual({
      kind: 'legacy-hex',
      keyText: TEXT_1,
    })
    expect(parseRouteKey(KEY_1, codec)).toEqual({ kind: 'legacy-hex', keyText: TEXT_1 })
  })

  it('refuses anything else, and hex that is not an x-only key', () => {
    expect(parseRouteKey('nope', codec)).toEqual({ kind: 'invalid' })
    expect(parseRouteKey('00'.repeat(32), codec)).toEqual({ kind: 'invalid' })
  })
})

describe('borrowLenderPath', () => {
  it("puts the lender's lk1 text in the path", () => {
    expect(borrowLenderPath(TEXT_1)).toBe('/borrow/' + TEXT_1)
  })
})
