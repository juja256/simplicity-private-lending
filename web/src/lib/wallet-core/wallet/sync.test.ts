import type { AssetId, OutPoint } from 'lwk_wasm'
import { describe, expect, it } from 'vitest'

import type { WalletCoin } from '@/lib/wallet-core/types'

import { readCoinBalances } from './sync'

const LBTC = 'aa'.repeat(32)
const TEST = 'bb'.repeat(32)

/** A stand-in coin: only what the balances read. */
function coin(txid: string, asset: string, value: bigint, height?: number): WalletCoin {
  return {
    outpoint: () =>
      ({ txid: () => ({ toString: () => txid }), vout: () => 0 }) as unknown as OutPoint,
    height: () => height,
    unblinded: () => ({
      asset: () => ({ toString: () => asset }) as unknown as AssetId,
      value: () => value,
    }),
  }
}

describe('readCoinBalances', () => {
  it('lists the coins no block confirms yet with the transaction that made each', () => {
    const balances = readCoinBalances([
      coin('11'.repeat(32), LBTC, 100n, 10),
      coin('22'.repeat(32), LBTC, 7n),
      coin('22'.repeat(32), TEST, 5n),
      coin('33'.repeat(32), TEST, 40n, 12),
    ])
    expect(balances).toEqual({
      total: { [LBTC]: '107', [TEST]: '45' },
      confirmed: { [LBTC]: '100', [TEST]: '40' },
      pending: { [LBTC]: '7', [TEST]: '5' },
      unconfirmed: [
        { txid: '22'.repeat(32), asset: LBTC, value: 7n },
        { txid: '22'.repeat(32), asset: TEST, value: 5n },
      ],
    })
  })
})
