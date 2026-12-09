// The app's chain reader: `chainReader` over the app's Esplora (`VITE_ESPLORA_BASE_URL`). Kept
// apart from `./chainWalk`, which stays free of the app's environment.
import { fetchTxOutspends, fetchTxStatus } from '@/api/esplora/methods'

import { type ChainReader, chainReader } from './chainWalk'
import type { PrivateFlowDeps } from './deps'

/** The chain as the app's Esplora serves it (`chainReader`). */
export function esploraChainReader(
  deps: Pick<PrivateFlowDeps, 'fetchTx' | 'fetchTipHeight'>,
): ChainReader {
  return chainReader(deps, {
    outspends: txid => fetchTxOutspends(txid),
    status: txid => fetchTxStatus(txid),
  })
}
