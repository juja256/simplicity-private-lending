import { describe, expect, it } from 'vitest'

import { wasm } from '@/test/wasm'

import {
  directoryCount,
  emptyDirectoryText,
  lendersPending,
  type LendersPendingInput,
  pastedKeyTarget,
} from './chooseLender'

// The lending key of the master blinding key [1; 32], as `keyText.test.ts` pins it.
const KEY = 'lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x'
const KEY_HEX = 'a9ddbd65b7c05e2f4317706cd0edd6a139b8b6ad44c0772d9805e87843ae9762'
/** Another key, as x-only hex: the wallet's own where a test needs one. */
const OWN = wasm.decodeLendingKey(wasm.LendingKey.fromMasterBlindingKey('02'.repeat(32)).keyText())
const keyTextOf = (pubkey: string) => wasm.encodeLendingKey(pubkey)

describe('pastedKeyTarget', () => {
  it('opens a pasted key on path 2, unmarked, and says why it will not', () => {
    expect(pastedKeyTarget(`  ${KEY}\n`, wasm, undefined)).toEqual({
      kind: 'go',
      to: `/borrow/${KEY}`,
    })
    expect(pastedKeyTarget('', wasm, undefined)).toEqual({
      kind: 'error',
      message: 'Paste the key your lender gave you.',
    })
    expect(pastedKeyTarget(KEY.slice(0, -1) + 'q', wasm, undefined)).toEqual({
      kind: 'error',
      message:
        "That isn't a valid lending key. A character is probably wrong: copy it again from your lender's message.",
    })
    expect(pastedKeyTarget(keyTextOf(OWN), wasm, OWN)).toEqual({
      kind: 'error',
      message: "That key is your own: you can't borrow from yourself.",
    })
  })

  it('opens a key pasted with a line break inside, as a copy across a line wrap leaves it', () => {
    expect(pastedKeyTarget(`${KEY.slice(0, 30)}\r\n${KEY.slice(30)}`, wasm, undefined)).toEqual({
      kind: 'go',
      to: `/borrow/${KEY}`,
    })
  })

  it('opens the lk1 path of a key pasted as 64 hex characters', () => {
    expect(pastedKeyTarget(KEY_HEX, wasm, OWN)).toEqual({ kind: 'go', to: `/borrow/${KEY}` })
  })
})

describe('directoryCount', () => {
  it('counts the lenders shown and those hidden', () => {
    expect(directoryCount(3, 0, false)).toBe('3 lenders')
    expect(directoryCount(1, 0, false)).toBe('1 lender')
    expect(directoryCount(3, 1, false)).toBe(
      "3 lenders, one more hidden because its terms don't verify",
    )
    expect(directoryCount(3, 2, false)).toBe(
      "3 lenders, 2 more hidden because their terms don't verify",
    )
    expect(directoryCount(0, 2, false)).toBe("2 lenders hidden because their terms don't verify")
    expect(directoryCount(0, 0, false)).toBe('No lenders yet')
  })

  it("says no other lender when the wallet's own entry is the one left out", () => {
    // F9: the borrower wallet's own entry is listed, and the list leaves it out.
    expect(directoryCount(0, 0, true)).toBe('No other lenders yet')
    expect(directoryCount(3, 0, true)).toBe('3 lenders')
    expect(directoryCount(0, 2, true)).toBe("2 lenders hidden because their terms don't verify")
  })
})

describe('emptyDirectoryText', () => {
  const pair = {
    principal: { id: '11'.repeat(32), decimals: 3, symbol: 'TEST' },
    collateral: { id: '22'.repeat(32), decimals: 8, symbol: 'tL-BTC' },
  }

  it('says no lender has published terms for the pair', () => {
    expect(emptyDirectoryText(pair, false)).toBe(
      'No lender has published terms for TEST against tL-BTC yet.',
    )
  })

  it("says no other lender when the wallet's own entry is the one left out", () => {
    expect(emptyDirectoryText(pair, true)).toBe(
      'No other lender has published terms for TEST against tL-BTC yet.',
    )
  })
})

describe('lendersPending', () => {
  const retry = () => undefined
  const failed = new Error('The indexer did not answer.')
  const loaded: LendersPendingInput = {
    identityError: null,
    wasmError: null,
    wasmLoaded: true,
    directory: { loaded: true, error: null },
    retryDirectory: retry,
    ownKey: 'ab'.repeat(32),
  }

  it('serves the directory once loaded, also when a refetch failed and kept its data', () => {
    expect(lendersPending(loaded)).toBeNull()
    // F1: a failed background refetch (window focus, the directory stale) keeps what was loaded:
    // the form, the key check and an open creation dialog stay.
    expect(lendersPending({ ...loaded, directory: { loaded: true, error: failed } })).toBeNull()
  })

  it('says the directory failed only when nothing was loaded', () => {
    expect(lendersPending({ ...loaded, directory: { loaded: false, error: failed } })).toEqual({
      kind: 'directory-error',
      error: failed,
      retry,
    })
    expect(lendersPending({ ...loaded, directory: { loaded: false, error: null } })).toEqual({
      kind: 'loading',
    })
  })

  it("waits for the wallet's key and the loan rules, and says which failed first", () => {
    expect(lendersPending({ ...loaded, ownKey: undefined })).toEqual({ kind: 'loading' })
    expect(lendersPending({ ...loaded, wasmLoaded: false })).toEqual({ kind: 'loading' })
    const noKey = new Error('No key.')
    const noWasm = new Error('No wasm.')
    expect(
      lendersPending({
        ...loaded,
        identityError: noKey,
        wasmError: noWasm,
        directory: { loaded: false, error: failed },
      }),
    ).toEqual({ kind: 'identity-error', error: noKey })
    expect(
      lendersPending({ ...loaded, wasmError: noWasm, directory: { loaded: false, error: failed } }),
    ).toEqual({ kind: 'wasm-error', error: noWasm })
  })
})
