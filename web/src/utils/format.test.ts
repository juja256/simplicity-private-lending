import { describe, expect, it } from 'vitest'

import { groupDecimalText } from './format'

describe('groupDecimalText', () => {
  it('groups the whole part in thousands and keeps the fraction', () => {
    expect(groupDecimalText('6200')).toBe('6,200')
    expect(groupDecimalText('6200.5')).toBe('6,200.5')
    expect(groupDecimalText('1234567.891')).toBe('1,234,567.891')
  })

  it('leaves a short number as it is', () => {
    expect(groupDecimalText('0.5')).toBe('0.5')
    expect(groupDecimalText('12')).toBe('12')
  })
})
