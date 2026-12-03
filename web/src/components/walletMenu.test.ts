import { describe, expect, it } from 'vitest'

import { disconnectOffer } from './walletMenu'

describe('the wallet menu’s Disconnect', () => {
  it('is offered while no private transaction runs', () => {
    expect(disconnectOffer({ txRunning: false })).toEqual({ isDisabled: false, reason: null })
  })

  it('waits, and says why, while a private transaction is built, signed or broadcast', () => {
    expect(disconnectOffer({ txRunning: true })).toEqual({
      isDisabled: true,
      reason: 'Finish the transaction first.',
    })
  })
})
