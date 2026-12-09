import { describe, expect, it } from 'vitest'

import { wasm } from '@/test/wasm'

import { draftLender, proposeSend, type ProposeSendInput } from './proposeSend'

const A = 'a9ddbd65b7c05e2f4317706cd0edd6a139b8b6ad44c0772d9805e87843ae9762'
const B = '7c3e0e6b5e8f2d1a4b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a'

const ready = {
  hasProposal: true,
  tipHeight: 100,
  coinsLoading: false,
  fewCoins: false,
  coinProblem: null,
  hasUnsentCreation: false,
}

describe('proposeSend', () => {
  // Review focus 2: path 1 sends only to the key the check allowed, and only if it is the
  // directory's key.
  it('sends path 1 only where the key check allows', () => {
    expect(proposeSend({ ...ready, path: 'directory', keySendTo: null, entryPubkey: A })).toEqual({
      sendTo: null,
      blocked: 'key',
    })
    expect(proposeSend({ ...ready, path: 'directory', keySendTo: A, entryPubkey: A })).toEqual({
      sendTo: A,
      blocked: null,
    })
    // a sendTo that is not the directory's key fails closed
    expect(proposeSend({ ...ready, path: 'directory', keySendTo: B, entryPubkey: A })).toEqual({
      sendTo: null,
      blocked: 'key',
    })
  })

  it("sends path 2 to the route's key, whatever the paste field says", () => {
    expect(proposeSend({ ...ready, path: 'pasted', keySendTo: null, entryPubkey: B })).toEqual({
      sendTo: B,
      blocked: null,
    })
    expect(proposeSend({ ...ready, path: 'pasted', keySendTo: A, entryPubkey: B })).toEqual({
      sendTo: B,
      blocked: null,
    })
  })

  it('names the first thing that blocks sending', () => {
    const everything: Omit<ProposeSendInput, 'path' | 'keySendTo' | 'entryPubkey'> = {
      hasProposal: false,
      tipHeight: 0,
      coinsLoading: true,
      fewCoins: true,
      coinProblem: 'Not enough coins.',
      hasUnsentCreation: true,
    }
    const lifted = [
      {},
      { hasProposal: true },
      { tipHeight: 100 },
      { coinsLoading: false },
      { fewCoins: false },
      { coinProblem: null },
      { hasUnsentCreation: false },
    ]
    const order = ['form', 'tip', 'coins-loading', 'coins', 'coins', 'unsent', null]

    // The key first, with nothing to send to.
    expect(
      proposeSend({ ...everything, path: 'directory', keySendTo: null, entryPubkey: A }),
    ).toEqual({ sendTo: null, blocked: 'key' })

    // Then the rest, in order, each with `sendTo` kept as the gate gave it.
    let state = everything
    lifted.forEach((lift, index) => {
      state = { ...state, ...lift }
      expect(proposeSend({ ...state, path: 'directory', keySendTo: A, entryPubkey: A })).toEqual({
        sendTo: A,
        blocked: order[index],
      })
      expect(proposeSend({ ...state, path: 'pasted', keySendTo: null, entryPubkey: B })).toEqual({
        sendTo: B,
        blocked: order[index],
      })
    })
  })
})

// Review focus 2, its last step: the draft's key is `sendTo`, never a directory entry's.
describe('proposeSend, the coins', () => {
  it('blocks on the coins while they are too few, or a split is on its way', () => {
    expect(
      proposeSend({ ...ready, fewCoins: true, path: 'pasted', keySendTo: null, entryPubkey: B }),
    ).toEqual({ sendTo: B, blocked: 'coins' })
  })
})

describe('draftLender', () => {
  const keyOf = (seed: string) => {
    const key = wasm.LendingKey.fromMasterBlindingKey(seed.repeat(32))
    return { pubkey: key.xOnlyPublicKey().toLowerCase(), keyText: key.keyText() }
  }
  const sendTo = keyOf('01')
  const lookalike = { ...keyOf('02'), name: 'Acme Capital' }

  it('takes the key and its text from sendTo, and only the name from the entry', () => {
    expect(draftLender(sendTo.pubkey, lookalike, wasm)).toEqual({ ...sendTo, name: 'Acme Capital' })
  })

  it('carries no name without one', () => {
    expect(draftLender(sendTo.pubkey, undefined, wasm)).toEqual(sendTo)
    // Path 2's entry of another key, with no verified directory entry: no name.
    const unnamed: { kind: 'pasted'; pubkey: string; keyText: string; name?: string } = {
      kind: 'pasted',
      ...keyOf('02'),
    }
    expect(draftLender(sendTo.pubkey, unnamed, wasm)).toEqual(sendTo)
  })
})
