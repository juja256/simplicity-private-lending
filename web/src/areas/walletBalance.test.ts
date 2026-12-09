import { describe, expect, it } from 'vitest'

import type { UnconfirmedCoin } from '@/lib/wallet-core/types'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'

import { isConfirming, shownBalance, walletLags } from './walletBalance'

const LBTC = 'aa'.repeat(32)
const TEST = 'bb'.repeat(32)
/** A transaction this browser sent. */
const SENT = '11'.repeat(32)
/** A transaction someone else sent the wallet. */
const INCOMING = '22'.repeat(32)

function record(fields: Partial<PrivateTxRecord> = {}): PrivateTxRecord {
  return {
    txid: SENT,
    kind: 'private_accept_offer',
    walletScriptPubkey: '0014' + '00'.repeat(20),
    offerTxid: '33'.repeat(32),
    txHex: '00',
    broadcastStatus: 'broadcast',
    confirmationStatus: 'processing',
    confirmations: null,
    createdAt: 1,
    updatedAt: 1,
    ...fields,
  }
}

function coin(txid: string, asset: string, value: bigint): UnconfirmedCoin {
  return { txid, asset, value }
}

describe('shownBalance', () => {
  it('is the confirmed balance while the app has sent nothing', () => {
    expect(shownBalance({ [TEST]: '470400000', [LBTC]: '190000' }, [], [])).toEqual({
      amounts: { [TEST]: 470_400_000n, [LBTC]: 190_000n },
      confirming: false,
    })
  })

  it("counts the change of the app's transaction as soon as it is sent, and says it confirms", () => {
    // The battle test: the lender's acceptance left 4.704 TEST confirmed and 2.9 TEST of change;
    // its fee coin left 0.0019 tL-BTC of change and nothing confirmed.
    const shown = shownBalance(
      { [TEST]: '470400000' },
      [coin(SENT, TEST, 290_000_000n), coin(SENT, LBTC, 190_000n)],
      [record()],
    )
    expect(shown).toEqual({
      amounts: { [TEST]: 760_400_000n, [LBTC]: 190_000n },
      confirming: true,
    })
  })

  it('counts what any kind of sent transaction pays the wallet: a claim, a split, a proposal', () => {
    for (const kind of [
      'private_claim_repayment',
      'private_split_coins',
      'private_create_offer',
    ] as const) {
      const shown = shownBalance({}, [coin(SENT, TEST, 5n)], [record({ kind })])
      expect(shown.amounts).toEqual({ [TEST]: 5n })
    }
  })

  it('leaves out a coin no block confirms yet that the app did not send', () => {
    const shown = shownBalance(
      { [LBTC]: '100' },
      [coin(INCOMING, LBTC, 50n), coin(SENT, LBTC, 7n)],
      [record()],
    )
    expect(shown.amounts).toEqual({ [LBTC]: 107n })
    expect(shownBalance({ [LBTC]: '100' }, [coin(INCOMING, LBTC, 50n)], [])).toEqual({
      amounts: { [LBTC]: 100n },
      confirming: false,
    })
  })

  it('leaves out a transaction signed but never broadcast, and one whose tracking gave up', () => {
    for (const fields of [
      { broadcastStatus: 'built' },
      { confirmationStatus: 'failed', errorMessage: 'Transaction tracking timed out.' },
    ] as const) {
      expect(shownBalance({ [LBTC]: '100' }, [coin(SENT, LBTC, 7n)], [record(fields)])).toEqual({
        amounts: { [LBTC]: 100n },
        confirming: false,
      })
    }
  })

  it('keeps counting the coins of a transaction confirmed before the wallet sees it confirmed', () => {
    for (const confirmationStatus of ['confirmed', 'finalized'] as const) {
      const shown = shownBalance(
        { [LBTC]: '100' },
        [coin(SENT, LBTC, 7n)],
        [record({ confirmationStatus, confirmations: 1 })],
      )
      expect(shown).toEqual({ amounts: { [LBTC]: 107n }, confirming: true })
    }
  })

  it('is the confirmed balance once the wallet holds the coins confirmed', () => {
    const shown = shownBalance(
      { [LBTC]: '107' },
      [],
      [record({ confirmationStatus: 'confirmed', confirmations: 1 })],
    )
    expect(shown).toEqual({ amounts: { [LBTC]: 107n }, confirming: false })
  })
})

describe('isConfirming', () => {
  it('while a broadcast transaction waits for its block, even one that pays the wallet nothing', () => {
    expect(isConfirming([], [record()])).toBe(true)
  })

  it('while the wallet holds a coin of a sent transaction unconfirmed', () => {
    expect(
      isConfirming([coin(SENT, LBTC, 7n)], [record({ confirmationStatus: 'finalized' })]),
    ).toBe(true)
  })

  it('not for a transaction signed but not sent, one given up, or a coin someone else sent', () => {
    expect(isConfirming([], [record({ broadcastStatus: 'built' })])).toBe(false)
    expect(isConfirming([coin(SENT, LBTC, 7n)], [record({ confirmationStatus: 'failed' })])).toBe(
      false,
    )
    expect(isConfirming([coin(INCOMING, LBTC, 7n)], [])).toBe(false)
  })
})

describe('walletLags', () => {
  it('while the wallet holds unconfirmed a coin of a transaction a block confirmed', () => {
    for (const confirmationStatus of ['confirmed', 'finalized'] as const) {
      expect(walletLags([coin(SENT, LBTC, 7n)], [record({ confirmationStatus })])).toBe(true)
    }
  })

  it('not while the transaction waits for its block: a scan has nothing new to find', () => {
    expect(walletLags([coin(SENT, LBTC, 7n)], [record()])).toBe(false)
  })

  it('not once the wallet holds the coins confirmed, nor for coins the app did not send', () => {
    const confirmed = record({ confirmationStatus: 'confirmed' })
    expect(walletLags([], [confirmed])).toBe(false)
    expect(walletLags([coin(INCOMING, LBTC, 7n)], [confirmed])).toBe(false)
    expect(walletLags([coin(SENT, LBTC, 7n)], [record({ confirmationStatus: 'failed' })])).toBe(
      false,
    )
  })
})
