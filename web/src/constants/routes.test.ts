import { describe, expect, it } from 'vitest'

import { borrowLenderPath, isFromDirectory, proposeLink } from './routes'

// The lending key of the master blinding key [1; 32], as `keyText.test.ts` pins it.
const KEY = 'lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x'

describe('proposeLink', () => {
  it("links borrowers to propose to a lender's key", () => {
    expect(proposeLink('https://lend.example', 'lk1z62a3')).toBe(
      'https://lend.example/borrow/lk1z62a3',
    )
  })
})

describe('the directory marker', () => {
  it("marks only the directory's path", () => {
    expect(borrowLenderPath(KEY)).toBe(`/borrow/${KEY}`)
    expect(borrowLenderPath(KEY, { fromDirectory: true })).toBe(`/borrow/${KEY}?from=directory`)
    expect(isFromDirectory(new URLSearchParams('from=directory'))).toBe(true)
    expect(isFromDirectory(new URLSearchParams('from=elsewhere'))).toBe(false)
    expect(isFromDirectory(new URLSearchParams(''))).toBe(false)
  })
})
