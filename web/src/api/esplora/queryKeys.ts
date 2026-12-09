export const esploraQueryKeys = {
  all: ['esplora'] as const,
  blockHeight: ['esplora', 'block', 'height'] as const,
  feeRate: ['esplora', 'feeRate'] as const,
  blockHash: (blockHeight: number) => ['esplora', 'block', 'hash', blockHeight] as const,
  tx: (txId: string) => ['esplora', 'tx', txId] as const,
  txOutspends: (txId: string) => ['esplora', 'tx', txId, 'outspends'] as const,
  txBlockHeight: (txId: string) => ['esplora', 'tx', txId, 'block-height'] as const,
  addressInfo: (address: string) => ['esplora', 'address', address, 'info'] as const,
  addressUtxo: (address: string) => ['esplora', 'address', address, 'utxo'] as const,
  addressTxs: (address: string, lastSeenTxId?: string) =>
    ['esplora', 'address', address, 'txs', lastSeenTxId] as const,
} as const

/**
 * A transaction's confirmations, followed until final: a dialog's (`useTxStatus`) and each saved
 * private transaction's (`PendingTransactionsProvider`). All refetch on `block_indexed`.
 */
export const txStatusQueryKeys = {
  all: () => ['tx-status'] as const,
  tx: (txid: string | null | undefined) => ['tx-status', txid] as const,
} as const
