import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { invalidateEventQueries } from './invalidateEventQueries'

describe('invalidateEventQueries', () => {
  it("refetches the private views and the tracked transactions' confirmations on each block", () => {
    const queryClient = new QueryClient()
    const keys = {
      offers: ['private', 'offers', 'liquidtestnet', '/api', '0014'],
      txStatus: ['tx-status', 'ab'.repeat(32)],
      directory: ['private-directory', '/api', 'list'],
      terms: ['private-offer-terms', 'liquidtestnet', '/api', 'owner', 'cd'.repeat(32), 'lender'],
    }
    for (const key of Object.values(keys)) queryClient.setQueryData(key, 1)

    invalidateEventQueries({ type: 'block_indexed', height: 2_714_212 }, queryClient)

    const invalidated = (key: unknown[]) => queryClient.getQueryState(key)?.isInvalidated
    expect(invalidated(keys.offers)).toBe(true)
    expect(invalidated(keys.txStatus)).toBe(true)
    // Off the per-block roots: no block changes them.
    expect(invalidated(keys.directory)).toBe(false)
    expect(invalidated(keys.terms)).toBe(false)
  })
})
