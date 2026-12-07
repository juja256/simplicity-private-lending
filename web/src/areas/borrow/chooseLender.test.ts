import { describe, expect, it } from 'vitest'

import { wasm } from '@/test/wasm'

import { directoryCount, pastedKeyTarget } from './chooseLender'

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

  it('opens the lk1 path of a key pasted as 64 hex characters', () => {
    expect(pastedKeyTarget(KEY_HEX, wasm, OWN)).toEqual({ kind: 'go', to: `/borrow/${KEY}` })
  })
})

describe('directoryCount', () => {
  it('counts the lenders shown and those hidden', () => {
    expect(directoryCount(3, 0)).toBe('3 lenders')
    expect(directoryCount(1, 0)).toBe('1 lender')
    expect(directoryCount(3, 1)).toBe("3 lenders, one more hidden because its terms don't verify")
    expect(directoryCount(3, 2)).toBe("3 lenders, 2 more hidden because their terms don't verify")
    expect(directoryCount(0, 2)).toBe("2 lenders hidden because their terms don't verify")
    expect(directoryCount(0, 0)).toBe('No lenders yet')
  })
})
