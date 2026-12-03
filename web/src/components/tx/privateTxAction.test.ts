import { describe, expect, it } from 'vitest'

import { privateTxAction } from './privateTxAction'

describe('privateTxAction', () => {
  it('confirms a new transaction while nothing is saved unsent', () => {
    expect(
      privateTxAction({ unsent: null, blockedNote: null, runStatus: 'idle', retryStatus: 'idle' }),
    ).toBe('confirm')
  })
  it('offers only to broadcast a saved transaction again', () => {
    expect(
      privateTxAction({
        unsent: { txid: 't' },
        blockedNote: null,
        runStatus: 'error',
        retryStatus: 'idle',
      }),
    ).toBe('broadcast-again')
  })
  it('offers nothing for a saved transaction that can no longer be sent, unless a retry is under way', () => {
    const blocked = {
      unsent: { txid: 't' },
      blockedNote: 'Its term has passed.',
      runStatus: 'idle' as const,
    }
    expect(privateTxAction({ ...blocked, retryStatus: 'idle' })).toBe('none')
    expect(privateTxAction({ ...blocked, retryStatus: 'pending' })).toBe('broadcast-again')
  })
})
