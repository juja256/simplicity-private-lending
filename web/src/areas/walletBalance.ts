// What the top bars say the wallet holds, and when the wallet scans again for a block. The flows
// spend confirmed coins only, but the bars also count what the app's own transactions pay back to
// the wallet before a block confirms them: the change, and what a claim, a cancellation or a split
// pays it. Each of those transactions was built, signed and broadcast here, so its coins are the
// wallet's once it confirms. A coin someone else sent counts once a block confirms it. Pure, so
// tests import it.
import type { UnconfirmedCoin } from '@/lib/wallet-core/types'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'

/**
 * The txids of the transactions this browser broadcast that may still confirm: neither signed and
 * never broadcast (`built`), nor given up on (`failed`).
 */
function sentTxids(privateTxs: PrivateTxRecord[]): Set<string> {
  return new Set(
    privateTxs
      .filter(
        record => record.broadcastStatus === 'broadcast' && record.confirmationStatus !== 'failed',
      )
      .map(record => record.txid),
  )
}

/**
 * Whether a transaction this browser sent still waits: broadcast and no block seen confirming it,
 * or the wallet still holds one of its coins unconfirmed (its scan has not seen the block yet).
 * The bars say "Confirming" meanwhile.
 */
export function isConfirming(
  unconfirmed: UnconfirmedCoin[],
  privateTxs: PrivateTxRecord[],
): boolean {
  const sent = sentTxids(privateTxs)
  return (
    privateTxs.some(
      record => sent.has(record.txid) && record.confirmationStatus === 'processing',
    ) || unconfirmed.some(coin => sent.has(coin.txid))
  )
}

export interface ShownBalance {
  /** By asset id: the confirmed coins, and the unconfirmed coins of this browser's transactions. */
  amounts: Record<string, bigint>
  /** `isConfirming`: part of the balance, or of what it left out, still waits for a block. */
  confirming: boolean
}

/**
 * The balance the bars show: the wallet's `confirmed` balance by asset, and its `unconfirmed`
 * coins that transactions this browser sent pay it (`sentTxids`).
 */
export function shownBalance(
  confirmed: Record<string, string>,
  unconfirmed: UnconfirmedCoin[],
  privateTxs: PrivateTxRecord[],
): ShownBalance {
  const sent = sentTxids(privateTxs)
  const amounts: Record<string, bigint> = {}
  for (const [asset, amount] of Object.entries(confirmed)) amounts[asset] = BigInt(amount)
  for (const coin of unconfirmed) {
    if (sent.has(coin.txid)) amounts[coin.asset] = (amounts[coin.asset] ?? 0n) + coin.value
  }
  return { amounts, confirming: isConfirming(unconfirmed, privateTxs) }
}

/**
 * Whether the wallet trails a block the app already saw: it holds unconfirmed a coin of a
 * transaction this browser sent that esplora reports confirmed. The indexer, esplora and the
 * wallet's scan see a new block a little apart, so the wallet scans again shortly until it agrees.
 */
export function walletLags(unconfirmed: UnconfirmedCoin[], privateTxs: PrivateTxRecord[]): boolean {
  const confirmed = new Set(
    privateTxs
      .filter(
        record =>
          record.broadcastStatus === 'broadcast' &&
          (record.confirmationStatus === 'confirmed' || record.confirmationStatus === 'finalized'),
      )
      .map(record => record.txid),
  )
  return unconfirmed.some(coin => confirmed.has(coin.txid))
}
