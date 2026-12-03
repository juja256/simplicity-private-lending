import { describe, expect, it } from 'vitest'

import { legacyFingerprint } from './legacyFingerprint'

// The lending key of the master blinding key [1; 32], as the wasm crate's tests pin it.
const KEY_1 = 'a9ddbd65b7c05e2f4317706cd0edd6a139b8b6ad44c0772d9805e87843ae9762'

describe('legacyFingerprint', () => {
  it('is the fingerprint the wasm crate gave the key before lk1 keys', async () => {
    expect(await legacyFingerprint(KEY_1)).toBe('1aa05299d34bb9f5')
  })

  it('refuses anything but 64 hex characters', async () => {
    await expect(legacyFingerprint('zz')).rejects.toThrow()
    await expect(legacyFingerprint(KEY_1.slice(2))).rejects.toThrow()
  })
})
