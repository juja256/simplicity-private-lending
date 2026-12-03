import type { MutationStatus } from '@tanstack/react-query'

/**
 * What a private transaction's form offers: to confirm a new transaction, to broadcast a saved
 * one again, or nothing (only "Discard").
 */
export type PrivateTxActionKind = 'confirm' | 'broadcast-again' | 'none'

export interface PrivateTxActionInput {
  /** The transaction an earlier attempt saved but no broadcast accepted, if any. */
  unsent: { txid: string } | null
  /** Why the saved transaction can no longer be broadcast, or null while it can. */
  blockedNote: string | null
  /**
   * The status of the run that builds a new transaction. It does not change the choice: once a
   * run saved a transaction it did not send, `unsent` holds it.
   */
  runStatus: MutationStatus
  /** The status of the broadcast again, where a `PrivateBroadcastError` already reads `'idle'`. */
  retryStatus: MutationStatus
}

/**
 * A saved, unsent transaction is only ever broadcast again, never rebuilt. A failed check or
 * broadcast returns to the form, which then offers to broadcast again, unless the saved
 * transaction can no longer be sent: then it offers nothing but "Discard", except while a retry
 * started before is still under way, or has settled.
 */
export function privateTxAction({
  unsent,
  blockedNote,
  retryStatus,
}: PrivateTxActionInput): PrivateTxActionKind {
  if (unsent === null) return 'confirm'
  const blocked = blockedNote !== null
  return blocked && retryStatus === 'idle' ? 'none' : 'broadcast-again'
}
