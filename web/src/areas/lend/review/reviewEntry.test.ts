import { describe, expect, it, vi } from 'vitest'

import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import { BLOCKS_PER_DAY } from '@/privateLending/lenderTerms'
import {
  TERM_PASSED_NOTE,
  TIP_UNKNOWN_NOTE,
  UNSENT_WITHOUT_TIP_NOTE,
} from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'

import { item, TIP } from '../testItems'
import { reviewEntry, SAVED_ACCEPTANCE_NOTE } from './reviewEntry'

// `isOpenedOffer` keeps only the configured pair: the assets `item()` uses.
vi.mock('@/constants/network-config', () => ({
  NETWORK_CONFIG: {
    collateralAsset: { id: 'c'.repeat(64), decimals: 8, symbol: 'tL-BTC' },
    principalAsset: { id: 'd'.repeat(64), decimals: 3, symbol: 'TEST' },
    policyAssetSatsUnit: 'sats',
  },
}))

const AMOUNTS = { principal: 5_000_000n, collateral: 8_500_000n }
const proposal = item('pending', 30 * BLOCKS_PER_DAY, AMOUNTS)
const EXPIRY = proposal.terms.loanExpirationTime

/** This browser's acceptance of `proposal`, saved and not broadcast unless `patch` says so. */
function acceptance(patch: Partial<PrivateTxRecord> = {}): PrivateTxRecord {
  return {
    txid: 'cd'.repeat(32),
    kind: 'private_accept_offer',
    walletScriptPubkey: '0014' + '00'.repeat(20),
    offerTxid: proposal.txid,
    txHex: '00',
    broadcastStatus: 'built',
    confirmationStatus: 'processing',
    confirmations: null,
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  }
}

type Input = Parameters<typeof reviewEntry>[0]

/** The entry of `proposal`, listed and loaded, at `TIP` with nothing saved, unless `patch` says. */
function entryOf(patch: Partial<Input> = {}, listed: PrivateOfferItem[] = [proposal]) {
  return reviewEntry({
    txid: proposal.txid,
    offers: { data: listed, isError: false },
    tipHeight: TIP,
    privateTxs: [],
    txsLoaded: true,
    ...patch,
  })
}

describe('reviewEntry', () => {
  it('waits for the scan, and says when it failed with nothing loaded', () => {
    expect(entryOf({ offers: { data: undefined, isError: false } })).toEqual({ kind: 'loading' })
    expect(entryOf({ offers: { data: undefined, isError: true } })).toEqual({ kind: 'failed' })
    // A failed refresh keeps what was loaded.
    expect(entryOf({ offers: { data: [proposal], isError: true } }).kind).toBe('open')
  })

  it('does not know an offer that is not among the opened ones addressed to this wallet', () => {
    expect(entryOf({ txid: 'ee'.repeat(32) })).toEqual({ kind: 'missing' })
    // `PrivateOfferItem.result` is 'verified' or 'invalid': an offer that did not open is either
    // invalid or has no terms.
    expect(entryOf({}, [{ ...proposal, result: 'invalid' }])).toEqual({ kind: 'missing' })
    expect(entryOf({}, [{ ...proposal, terms: null }])).toEqual({ kind: 'missing' })
    expect(entryOf({}, [{ ...proposal, candidate: null }])).toEqual({ kind: 'missing' })
    expect(entryOf({}, [{ ...proposal, role: 'borrower' }])).toEqual({ kind: 'missing' })
    // The same offer, opened: the rule above is not refusing every item.
    expect(entryOf()).toEqual({ kind: 'open', item: proposal, accept: { kind: 'ready' } })
  })

  it('says what happened to an offer that is no longer pending', () => {
    const active = item('active', 30 * BLOCKS_PER_DAY, AMOUNTS)
    const cancelled = item('cancelled', 30 * BLOCKS_PER_DAY, AMOUNTS)
    expect(entryOf({ txid: active.txid }, [active])).toEqual({
      kind: 'not-pending',
      status: 'active',
    })
    expect(entryOf({ txid: cancelled.txid }, [cancelled])).toEqual({
      kind: 'not-pending',
      status: 'cancelled',
    })
  })

  it("offers a fresh acceptance only once this browser's records have loaded", () => {
    expect(entryOf({ txsLoaded: false })).toMatchObject({
      kind: 'open',
      accept: { kind: 'waiting', note: 'Checking this browser for a saved acceptance…' },
    })
    expect(SAVED_ACCEPTANCE_NOTE).toBe('Checking this browser for a saved acceptance…')
    // Not even with a saved acceptance in the list yet.
    expect(entryOf({ txsLoaded: false, privateTxs: [acceptance()] })).toMatchObject({
      accept: { kind: 'waiting', note: SAVED_ACCEPTANCE_NOTE },
    })
  })

  it('offers to broadcast a saved acceptance again, never a fresh one', () => {
    const record = acceptance()
    expect(entryOf({ privateTxs: [record] })).toEqual({
      kind: 'open',
      item: proposal,
      accept: { kind: 'unsent', record, sendable: true },
    })
    // A discarded one is gone: a fresh acceptance again.
    expect(entryOf({ privateTxs: [acceptance({ discardedAt: 2 })] })).toMatchObject({
      accept: { kind: 'ready' },
    })
  })

  it('offers only to discard a saved acceptance whose term passed', () => {
    const record = acceptance()
    expect(entryOf({ tipHeight: EXPIRY, privateTxs: [record] })).toMatchObject({
      accept: { kind: 'unsent', record, sendable: false },
    })
    // While the tip is unknown it cannot be told: it waits, and is never fresh.
    expect(entryOf({ tipHeight: 0, privateTxs: [record] })).toMatchObject({
      accept: { kind: 'waiting', note: UNSENT_WITHOUT_TIP_NOTE },
    })
    expect(UNSENT_WITHOUT_TIP_NOTE).toBe(
      `Your transaction was signed but not broadcast. ${TIP_UNKNOWN_NOTE}`,
    )
  })

  it("waits while this browser's acceptance confirms, even when the indexer still lists the offer pending", () => {
    const sent = acceptance({ broadcastStatus: 'broadcast', confirmationStatus: 'processing' })
    expect(entryOf({ privateTxs: [sent] })).toMatchObject({
      kind: 'open',
      accept: { kind: 'processing' },
    })
    const confirmed = acceptance({ broadcastStatus: 'broadcast', confirmationStatus: 'confirmed' })
    expect(entryOf({ privateTxs: [confirmed] })).toMatchObject({ accept: { kind: 'processing' } })
    // Even past the term: it was sent in time.
    expect(entryOf({ tipHeight: EXPIRY, privateTxs: [sent] })).toMatchObject({
      accept: { kind: 'processing' },
    })
  })

  it('waits for the tip, and closes once the term has passed', () => {
    expect(entryOf({ tipHeight: 0 })).toMatchObject({
      accept: { kind: 'waiting', note: TIP_UNKNOWN_NOTE },
    })
    expect(entryOf({ tipHeight: EXPIRY - 1 })).toMatchObject({ accept: { kind: 'ready' } })
    expect(entryOf({ tipHeight: EXPIRY })).toMatchObject({
      accept: { kind: 'closed', note: TERM_PASSED_NOTE },
    })
  })
})
