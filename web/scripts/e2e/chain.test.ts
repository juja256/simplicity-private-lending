import { afterEach, describe, expect, it, vi } from 'vitest'

import { creationTxid, fixture } from '@/test/privateChain'

import { createChain } from './chain'

const API = 'https://esplora.test/api'
const SENT = creationTxid
const OTHER = 'bb'.repeat(32)

/** A fake esplora: `POST /tx` accepts anything; each GET answers the next status for its route. */
function fakeEsplora(answers: Record<string, number[]>) {
  const asked: string[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const route = url.slice(API.length)
    if (init?.method === 'POST') return new Response(SENT, { status: 200 })
    asked.push(route)
    const status = answers[route]?.shift() ?? 404
    return new Response(status === 200 ? '[]' : 'Transaction not found', { status })
  })
  return asked
}

describe('createChain', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('waits out a 404 for a transaction it just broadcast', async () => {
    const asked = fakeEsplora({ [`/tx/${SENT}/outspends`]: [404, 404, 200] })
    const chain = createChain(API, { notFoundRetryMs: 0 })

    await chain.broadcast(fixture.creation_tx)

    expect(await chain.fetchOutspends(SENT)).toEqual([])
    expect(asked).toEqual(Array(3).fill(`/tx/${SENT}/outspends`))
  })

  it('waits out a 404 after a rebroadcast that esplora calls already known', async () => {
    const asked = fakeEsplora({ [`/tx/${SENT}/status`]: [404, 200] })
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const route = url.slice(API.length)
      if (init?.method === 'POST') return new Response('txn-already-known', { status: 400 })
      asked.push(route)
      return route === `/tx/${SENT}/status` && asked.length > 1
        ? new Response('{"confirmed":false}', { status: 200 })
        : new Response('Transaction not found', { status: 404 })
    })
    const chain = createChain(API, { notFoundRetryMs: 0 })

    await expect(chain.broadcast(fixture.creation_tx)).rejects.toThrow('already')

    expect(await chain.fetchStatus(SENT)).toEqual({ confirmed: false })
    expect(asked).toEqual(Array(2).fill(`/tx/${SENT}/status`))
  })

  it('fails at once on a 404 for a transaction it did not broadcast', async () => {
    const asked = fakeEsplora({})
    const chain = createChain(API, { notFoundRetryMs: 0 })

    await expect(chain.fetchOutspends(OTHER)).rejects.toThrow('404')
    expect(asked).toEqual([`/tx/${OTHER}/outspends`])
  })

  it('gives up on a broadcast transaction that stays unknown', async () => {
    const asked = fakeEsplora({})
    const chain = createChain(API, { notFoundRetryMs: 0 })

    await chain.broadcast(fixture.creation_tx)

    await expect(chain.fetchOutspends(SENT)).rejects.toThrow('404')
    expect(asked.length).toBeGreaterThan(1)
    expect(asked.length).toBeLessThanOrEqual(10)
  })
})
