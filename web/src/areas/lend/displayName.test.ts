import { describe, expect, it } from 'vitest'

import { displayNameError, nameFieldError } from './displayName'

describe('displayNameError', () => {
  it('refuses what the indexer refuses, and nothing else', () => {
    expect(displayNameError('Acme Capital')).toBeNull()
    expect(displayNameError('')).toBe('A name has 1 to 64 characters.')
    expect(displayNameError('a'.repeat(65))).toBe('A name has 1 to 64 characters.')
    expect(displayNameError(' Acme')).toBe('A name cannot start or end with a space.')
    expect(displayNameError('Ac\u0007me')).toBe('A name cannot contain control characters.')
  })
})

describe('nameFieldError', () => {
  it('says nothing at an empty field nobody typed in', () => {
    expect(nameFieldError('', false)).toBeNull()
  })

  it('asks for a name once the field was cleared', () => {
    // F12: clearing the name disabled "Sign and publish" with no message at the field.
    expect(nameFieldError('', true)).toBe('Enter a name for the directory.')
  })

  it('says why the indexer would refuse a name typed', () => {
    expect(nameFieldError('Acme Capital', true)).toBeNull()
    expect(nameFieldError('Acme ', true)).toBe('A name cannot start or end with a space.')
    expect(nameFieldError('a'.repeat(65), false)).toBe('A name has 1 to 64 characters.')
  })
})
