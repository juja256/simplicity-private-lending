// Where a proposal may go, and what blocks sending it now (spec 5.4). The draft's key is always the
// `sendTo` this gives: on path 1 the key check's, and only when it is the directory's key; on path
// 2 the route's. This module is pure, so tests import it.
import type { KeyCodec } from '@/privateLending/keyText'

/** The first thing that keeps "Lock collateral and send" disabled. */
export type ProposeBlock = 'key' | 'form' | 'tip' | 'coins-loading' | 'coins' | 'unsent'

export interface ProposeSendInput {
  path: 'directory' | 'pasted'
  /** `useKeyCheck`'s `view.sendTo`; ignored on path 2. */
  keySendTo: string | null
  /** The directory lender's key (path 1) or the route's (path 2), x-only hex. */
  entryPubkey: string
  /** The form, with its message, makes a proposal. */
  hasProposal: boolean
  /** 0 while the chain tip is unknown. */
  tipHeight: number
  coinsLoading: boolean
  /**
   * The wallet holds fewer coins than a proposal spends, or waits for a split to give it more
   * (`proposeCoinNotice`): the notice says which.
   */
  fewCoins: boolean
  /** Why the wallet's coins cannot pay the collateral and the fee, or null. */
  coinProblem: string | null
  /** A signed creation was not broadcast: a new one could spend the same coins. */
  hasUnsentCreation: boolean
}

/** The first of the form, the tip and the coins that blocks sending, or null. */
function blockAfterKey(input: ProposeSendInput): ProposeBlock | null {
  if (!input.hasProposal) return 'form'
  if (input.tipHeight <= 0) return 'tip'
  if (input.coinsLoading) return 'coins-loading'
  if (input.fewCoins || input.coinProblem !== null) return 'coins'
  if (input.hasUnsentCreation) return 'unsent'
  return null
}

/**
 * The key a proposal may go to (lowercase x-only hex), or null, and the first thing that blocks
 * sending, or null when nothing does. On path 1 a key check that allows a key other than the
 * directory's fails closed. A block after the key keeps `sendTo`, so the page can still say where
 * the proposal would go.
 */
export function proposeSend(input: ProposeSendInput): {
  sendTo: string | null
  blocked: ProposeBlock | null
} {
  const entry = input.entryPubkey.toLowerCase()
  const checked = input.keySendTo?.toLowerCase() ?? null
  const sendTo = input.path === 'pasted' ? entry : checked === entry ? entry : null
  return { sendTo, blocked: sendTo === null ? 'key' : blockAfterKey(input) }
}

/**
 * The draft's lender: `sendTo`, the only key a proposal may go to, with its `lk1` text, and the
 * name of the verified entry the page shows, if it has one. Only the name is read from `entry`:
 * never its key, so the draft's key cannot come from a directory entry on its own.
 */
export function draftLender(
  sendTo: string,
  entry: { name?: string } | undefined,
  codec: Pick<KeyCodec, 'encodeLendingKey'>,
): { pubkey: string; keyText: string; name?: string } {
  const name = entry?.name
  return {
    pubkey: sendTo,
    keyText: codec.encodeLendingKey(sendTo),
    ...(name === undefined ? {} : { name }),
  }
}
