import { describe, expect, it } from 'vitest'

import { proposeLink } from './routes'

describe('proposeLink', () => {
  it("links borrowers to propose to a lender's key", () => {
    expect(proposeLink('https://lend.example', 'lk1z62a3')).toBe(
      'https://lend.example/borrow/lk1z62a3',
    )
  })
})
