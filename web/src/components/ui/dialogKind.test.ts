import { describe, expect, it } from 'vitest'

import { dialogKind } from './dialogKind'

describe('dialogKind', () => {
  it('picks the kind as the dialog opens, from the viewport then', () => {
    expect(dialogKind(null, true, true)).toBe('drawer')
    expect(dialogKind(null, true, false)).toBe('modal')
  })
  it('keeps the kind while open, so a rotation never unmounts a transaction', () => {
    expect(dialogKind('drawer', true, false)).toBe('drawer')
    expect(dialogKind('modal', true, true)).toBe('modal')
  })
  it('forgets the kind once closed', () => {
    expect(dialogKind('drawer', false, true)).toBeNull()
  })
})
