import { describe, expect, it, vi } from 'vitest'

import type { PrivateOfferStatus, PrivateUtxo, PrivateUtxoType } from '@/api/indexer/private'
import { item, TIP } from '@/areas/lend/testItems'
import { asBorrowerError } from '@/privateLending/borrowerErrors'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import { BLOCKS_PER_DAY } from '@/privateLending/lenderTerms'
import {
  borrowerView,
  type OpenedOfferItem,
  UNSENT_WITHOUT_TIP_NOTE,
} from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { ErrorHandler } from '@/utils/errorHandler'

import { loanReadNote, panelFigures, repayEntry } from './repayEntry'

// `isOpenedOffer` keeps only the configured pair: the assets `item()` uses.
vi.mock('@/constants/network-config', () => ({
  NETWORK_CONFIG: {
    collateralAsset: { id: 'c'.repeat(64), decimals: 8, symbol: 'tL-BTC' },
    principalAsset: { id: 'd'.repeat(64), decimals: 3, symbol: 'TEST' },
    policyAssetSatsUnit: 'sats',
  },
}))

const AMOUNTS = { principal: 5_000_000n, collateral: 8_500_000n }
const ACCEPTANCE_TXID = 'aa'.repeat(32)
const CLAIM_TXID = 'bb'.repeat(32)

function utxo(type: PrivateUtxoType, spentBy: string | null): PrivateUtxo {
  return {
    utxo_type: type,
    txid: ACCEPTANCE_TXID,
    vout: type === 'active_offer' ? 1 : 2,
    created_at_height: TIP - BLOCKS_PER_DAY,
    spent_txid: spentBy,
    spent_at_height: spentBy === null ? null : TIP,
  }
}

/** The acceptance's outputs once the principal was received: the loan unspent, the claim listed. */
const RECEIVED = [utxo('active_offer', null), utxo('principal', CLAIM_TXID)]

/** The borrower's loan with `status`, its candidate listing `utxos`, expiring `blocksLeft` on. */
function borrowed(
  status: PrivateOfferStatus,
  utxos: PrivateUtxo[],
  blocksLeft = 30 * BLOCKS_PER_DAY,
): OpenedOfferItem {
  const base = item(status, blocksLeft, AMOUNTS, false, { role: 'borrower' })
  return { ...base, candidate: { ...base.candidate, utxos } }
}

const loan = borrowed('active', RECEIVED)
const EXPIRY = loan.terms.loanExpirationTime

/** The loan read on chain: 2,500 TEST paid, 12,795.90 TEST still owed. */
const FIGURES: LoanFigures = {
  loanOutpoint: `${ACCEPTANCE_TXID}:1`,
  installments: [{ outpoint: `${'cc'.repeat(32)}:2`, amount: 2_500_000n }],
  paid: 2_500_000n,
  remaining: 12_795_900n,
  collateral: 22_587_053n,
}

/** This browser's payment of `offer`, saved and not broadcast unless `patch` says so. */
function payment(
  kind: 'private_installment' | 'private_repay_offer',
  patch: Partial<PrivateTxRecord> = {},
  offer: OpenedOfferItem = loan,
): PrivateTxRecord {
  return {
    txid: 'cd'.repeat(32),
    kind,
    walletScriptPubkey: '0014' + '00'.repeat(20),
    offerTxid: offer.txid,
    txHex: '00',
    broadcastStatus: 'built',
    confirmationStatus: 'processing',
    confirmations: null,
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  }
}

type Input = Parameters<typeof repayEntry>[0]

/** The entry of `listed[0]`, loaded and read at `TIP` with nothing saved, unless `patch` says. */
function entryOf(patch: Partial<Input> = {}, listed: PrivateOfferItem[] = [loan]) {
  return repayEntry({
    txid: listed[0]?.txid ?? loan.txid,
    offers: { data: listed, isError: false },
    tipHeight: TIP,
    privateTxs: [],
    txsLoaded: true,
    loan: { figures: FIGURES },
    ...patch,
  })
}

const RECORDS_NOTE = 'Checking this browser for a saved payment…'

describe('repayEntry', () => {
  it('waits for the scan, and says when it failed with nothing loaded', () => {
    expect(entryOf({ offers: { data: undefined, isError: false } })).toEqual({ kind: 'loading' })
    expect(entryOf({ offers: { data: undefined, isError: true } })).toEqual({
      kind: 'failed',
      saved: null,
    })
    // A failed refresh keeps what was loaded.
    expect(entryOf({ offers: { data: [loan], isError: true } }).kind).toBe('open')
  })

  it('does not know a loan that is not among the opened ones this wallet borrowed', () => {
    expect(entryOf({ txid: 'ee'.repeat(32) })).toEqual({ kind: 'missing' })
    expect(entryOf({}, [{ ...loan, role: 'lender' }])).toEqual({ kind: 'missing' })
    expect(entryOf({}, [{ ...loan, result: 'invalid' }])).toEqual({ kind: 'missing' })
    expect(entryOf({}, [{ ...loan, candidate: null }])).toEqual({ kind: 'missing' })
    // The same loan, opened: the rule above is not refusing every item.
    expect(entryOf()).toEqual({ kind: 'open', item: loan, pay: { kind: 'ready' } })
  })

  // F3: a saved, unsent payment is reached while the scan failed, or the loan's terms did not open
  // this sync: the full repayment to broadcast again as saved or discard, an installment only to
  // discard (its term check needs the terms). Nothing is ever built there.
  describe('without the loan', () => {
    const failed = { offers: { data: undefined, isError: true } }
    const repayment = payment('private_repay_offer')
    const installment = payment('private_installment')

    it('reaches a saved full repayment while the scan failed, to broadcast again', () => {
      expect(entryOf({ ...failed, privateTxs: [repayment] })).toEqual({
        kind: 'failed',
        saved: { record: repayment, sendable: true },
      })
    })

    it('reaches a saved installment while the scan failed, only to discard', () => {
      expect(entryOf({ ...failed, privateTxs: [installment] })).toEqual({
        kind: 'failed',
        saved: { record: installment, sendable: false },
      })
    })

    it('says only that the scan failed with nothing saved, or before the records load', () => {
      expect(entryOf(failed)).toEqual({ kind: 'failed', saved: null })
      expect(entryOf({ ...failed, privateTxs: [repayment], txsLoaded: false })).toEqual({
        kind: 'failed',
        saved: null,
      })
      // Discarded, sent, or another loan's: nothing to reach here.
      for (const record of [
        payment('private_repay_offer', { discardedAt: 2 }),
        payment('private_repay_offer', { broadcastStatus: 'broadcast' }),
        { ...repayment, offerTxid: 'ee'.repeat(32) },
      ]) {
        expect(entryOf({ ...failed, privateTxs: [record] })).toEqual({
          kind: 'failed',
          saved: null,
        })
      }
    })

    it("says a loan whose terms did not open is the borrower's, with a saved payment or none", () => {
      const unopened: PrivateOfferItem = { ...loan, terms: null }
      const note = 'Its terms could not be opened; retried on the next sync.'
      expect(entryOf({}, [unopened])).toEqual({ kind: 'unopened', note, saved: null })
      expect(entryOf({ privateTxs: [repayment] }, [unopened])).toEqual({
        kind: 'unopened',
        note,
        saved: { record: repayment, sendable: true },
      })
      expect(entryOf({ privateTxs: [installment] }, [unopened])).toEqual({
        kind: 'unopened',
        note,
        saved: { record: installment, sendable: false },
      })
      expect(entryOf({ privateTxs: [repayment], txsLoaded: false }, [unopened])).toEqual({
        kind: 'unopened',
        note,
        saved: null,
      })
    })
  })

  it('says what became of a loan that is not active', () => {
    const pending = borrowed('pending', [utxo('pending_offer', null)])
    expect(entryOf({}, [pending])).toEqual({ kind: 'closed', status: { kind: 'waiting' } })
    const late = borrowed('pending', [utxo('pending_offer', null)], 0)
    expect(entryOf({}, [late])).toEqual({ kind: 'closed', status: { kind: 'notAccepted' } })
    const repaid = borrowed('repaid', [utxo('active_offer', CLAIM_TXID)])
    expect(entryOf({}, [repaid])).toEqual({ kind: 'closed', status: { kind: 'repaid' } })
    const cancelled = borrowed('cancelled', [utxo('pending_offer', CLAIM_TXID)])
    expect(entryOf({}, [cancelled])).toEqual({ kind: 'closed', status: { kind: 'cancelled' } })
    const liquidated = borrowed('liquidated', [utxo('active_offer', CLAIM_TXID)], -BLOCKS_PER_DAY)
    expect(entryOf({}, [liquidated])).toEqual({
      kind: 'closed',
      status: { kind: 'collateralTaken' },
    })
  })

  it("reaches a saved payment even when the loan closed since, as My loans' row does", () => {
    // Liquidated after its term, with this browser's full repayment saved: its broadcast fails,
    // and the page then offers Discard. Never a closed page with no way to discard it.
    const liquidated = borrowed('liquidated', [utxo('active_offer', CLAIM_TXID)], -BLOCKS_PER_DAY)
    const repayment = payment('private_repay_offer', {}, liquidated)
    expect(entryOf({ privateTxs: [repayment] }, [liquidated])).toEqual({
      kind: 'open',
      item: liquidated,
      pay: { kind: 'unsent', record: repayment, sendable: true },
    })
    // A saved installment of it is past its term: only Discard.
    const installment = payment('private_installment', {}, liquidated)
    expect(entryOf({ privateTxs: [installment] }, [liquidated])).toEqual({
      kind: 'open',
      item: liquidated,
      pay: { kind: 'unsent', record: installment, sendable: false },
    })
    // Repaid since, from another device, likewise.
    const repaid = borrowed('repaid', [utxo('active_offer', CLAIM_TXID)])
    const onRepaid = payment('private_repay_offer', {}, repaid)
    expect(entryOf({ privateTxs: [onRepaid] }, [repaid])).toMatchObject({
      kind: 'open',
      pay: { kind: 'unsent', record: onRepaid, sendable: true },
    })
    // Until the records say whether one is saved, the closed loan waits for them.
    expect(entryOf({ txsLoaded: false }, [liquidated])).toEqual({
      kind: 'open',
      item: liquidated,
      pay: { kind: 'waiting', note: RECORDS_NOTE },
    })
  })

  it('asks to receive the principal before any payment', () => {
    const accepted = borrowed('active', [utxo('active_offer', null), utxo('principal', null)])
    expect(entryOf({}, [accepted])).toEqual({
      kind: 'open',
      item: accepted,
      pay: {
        kind: 'blocked',
        note: 'Receive your principal first: once you repay, it can no longer be received.',
      },
    })
  })

  it("offers nothing until this browser's records have loaded", () => {
    expect(entryOf({ txsLoaded: false })).toEqual({
      kind: 'open',
      item: loan,
      pay: { kind: 'waiting', note: RECORDS_NOTE },
    })
    // Not even with a saved payment in the list yet.
    expect(
      entryOf({ txsLoaded: false, privateTxs: [payment('private_installment')] }),
    ).toMatchObject({ pay: { kind: 'waiting', note: RECORDS_NOTE } })
  })

  it('offers to broadcast a saved payment again, never a fresh one', () => {
    const installment = payment('private_installment')
    expect(entryOf({ tipHeight: EXPIRY - 1, privateTxs: [installment] })).toEqual({
      kind: 'open',
      item: loan,
      pay: { kind: 'unsent', record: installment, sendable: true },
    })
    // A repayment is never blocked by the term.
    const repayment = payment('private_repay_offer')
    expect(entryOf({ tipHeight: EXPIRY + 10, privateTxs: [repayment] })).toMatchObject({
      pay: { kind: 'unsent', record: repayment, sendable: true },
    })
    // Whatever the loan's read says.
    expect(entryOf({ privateTxs: [repayment], loan: {} })).toMatchObject({
      pay: { kind: 'unsent', record: repayment, sendable: true },
    })
    // A discarded one is gone: a fresh payment again.
    expect(entryOf({ privateTxs: [payment('private_installment', { discardedAt: 2 })] })).toEqual({
      kind: 'open',
      item: loan,
      pay: { kind: 'ready' },
    })
  })

  it('offers only to discard a saved installment whose term passed, and waits without a tip', () => {
    const installment = payment('private_installment')
    expect(entryOf({ tipHeight: EXPIRY, privateTxs: [installment] })).toMatchObject({
      pay: { kind: 'unsent', record: installment, sendable: false },
    })
    // While the tip is unknown it cannot be told: it waits, and is never fresh.
    expect(entryOf({ tipHeight: 0, privateTxs: [installment] })).toMatchObject({
      pay: { kind: 'waiting', note: UNSENT_WITHOUT_TIP_NOTE },
    })
    // A repayment needs no tip.
    const repayment = payment('private_repay_offer')
    expect(entryOf({ tipHeight: 0, privateTxs: [repayment] })).toMatchObject({
      pay: { kind: 'unsent', record: repayment, sendable: true },
    })
  })

  it("waits while this browser's payment confirms", () => {
    const sent = payment('private_installment', { broadcastStatus: 'broadcast' })
    expect(entryOf({ privateTxs: [sent] })).toEqual({
      kind: 'open',
      item: loan,
      pay: { kind: 'processing' },
    })
    const confirmed = payment('private_repay_offer', {
      broadcastStatus: 'broadcast',
      confirmationStatus: 'confirmed',
    })
    expect(entryOf({ privateTxs: [confirmed] })).toMatchObject({ pay: { kind: 'processing' } })
    // The indexer may list the loan repaid by another transaction than this browser's repayment:
    // the repayment holds the page until the indexer lists it, or it is final.
    const repaid = borrowed('repaid', [utxo('active_offer', CLAIM_TXID)])
    const repaying = payment(
      'private_repay_offer',
      { broadcastStatus: 'broadcast', confirmationStatus: 'confirmed' },
      repaid,
    )
    expect(entryOf({ privateTxs: [repaying] }, [repaid])).toEqual({
      kind: 'open',
      item: repaid,
      pay: { kind: 'processing' },
    })
  })

  // F3: the page moves on a block before the payment is final, once the indexer lists it.
  it("moves on once this browser's payment is confirmed and the indexer lists it", () => {
    const PAYMENT_TXID = 'cd'.repeat(32)
    const confirmed = {
      broadcastStatus: 'broadcast',
      confirmationStatus: 'confirmed',
      confirmations: 1,
    } as const
    // The installment listed: it spent the loan and left the next one at its output 1.
    const nextLoan: PrivateUtxo = {
      ...utxo('active_offer', null),
      txid: PAYMENT_TXID,
      created_at_height: TIP,
    }
    const paidOnce = borrowed('active', [
      utxo('active_offer', PAYMENT_TXID),
      utxo('principal', CLAIM_TXID),
      nextLoan,
    ])
    const installment = payment('private_installment', confirmed, paidOnce)
    expect(entryOf({ privateTxs: [installment] }, [paidOnce])).toEqual({
      kind: 'open',
      item: paidOnce,
      pay: { kind: 'ready' },
    })
    // The full repayment listed: it spent the loan, which closed.
    const repaid = borrowed('repaid', [
      utxo('active_offer', PAYMENT_TXID),
      utxo('principal', CLAIM_TXID),
    ])
    const repayment = payment('private_repay_offer', confirmed, repaid)
    expect(entryOf({ privateTxs: [repayment] }, [repaid])).toEqual({
      kind: 'closed',
      status: { kind: 'repaid' },
    })
  })

  it('waits for the loan, and says when its read failed or what it owes is unknown', () => {
    expect(entryOf({ loan: {} })).toMatchObject({
      pay: { kind: 'waiting', note: 'Reading the loan…' },
    })
    const error = new Error('esplora is down')
    expect(entryOf({ loan: { error } })).toMatchObject({
      pay: {
        kind: 'blocked',
        note: `The loan could not be read: ${ErrorHandler.describe(asBorrowerError(error))}`,
      },
    })
    const unknown: LoanFigures = { ...FIGURES, remaining: undefined }
    const note = borrowerView(loan, TIP, unknown).note
    expect(typeof note).toBe('string')
    expect(entryOf({ loan: { figures: unknown } })).toMatchObject({
      pay: { kind: 'blocked', note },
    })
  })

  it('blocks a payment My loans would not offer, with its note', () => {
    // No receipt of the principal listed: repaying would burn the only key to it.
    const unlisted = borrowed('active', [utxo('active_offer', null)])
    expect(entryOf({}, [unlisted])).toMatchObject({
      pay: { kind: 'blocked', note: borrowerView(unlisted, TIP, FIGURES).note },
    })
    // No loan listed open: `borrowerView` gives no note, so the entry says why.
    const spent = borrowed('active', [
      utxo('active_offer', CLAIM_TXID),
      utxo('principal', CLAIM_TXID),
    ])
    expect(entryOf({}, [spent])).toMatchObject({
      pay: { kind: 'blocked', note: 'The indexer no longer lists this loan as open.' },
    })
  })

  it('offers a payment once the loan is read', () => {
    expect(entryOf()).toEqual({ kind: 'open', item: loan, pay: { kind: 'ready' } })
    // Past the term too: the full repayment takes the collateral back until the lender does.
    expect(entryOf({ tipHeight: EXPIRY + 10 })).toMatchObject({ pay: { kind: 'ready' } })
  })
})

// F7: a loan that ended is reached only for a payment this browser saved or sends; its last loan
// output is no longer its debt or its collateral, so the panel states none of its figures.
describe('panelFigures', () => {
  it('gives the panel the figures of a loan that takes payments, and none of one that ended', () => {
    expect(panelFigures({ kind: 'active', blocksLeft: 10 }, FIGURES)).toBe(FIGURES)
    expect(panelFigures({ kind: 'accepted' }, FIGURES)).toBe(FIGURES)
    for (const kind of [
      'waiting',
      'notAccepted',
      'repaid',
      'cancelled',
      'collateralTaken',
    ] as const) {
      expect(panelFigures({ kind }, FIGURES)).toBeUndefined()
    }
  })
})

describe('loanReadNote', () => {
  const failed = new Error('The esplora did not answer.')

  // Only a loan that ended (`panelFigures` gives none of its figures) has nothing said for them:
  // a loan that takes payments still says it is reading, or why its read failed, also while the
  // page offers no payment on it.
  it('says the loan is read, or why its read failed, while it takes payments', () => {
    for (const status of [{ kind: 'active', blocksLeft: 10 }, { kind: 'accepted' }] as const) {
      expect(loanReadNote(status, undefined)).toBe('reading')
      expect(loanReadNote(status, failed)).toBe('failed')
    }
  })

  it('says nothing of the figures of a loan that ended', () => {
    for (const kind of [
      'waiting',
      'notAccepted',
      'repaid',
      'cancelled',
      'collateralTaken',
    ] as const) {
      expect(loanReadNote({ kind }, undefined)).toBeNull()
      expect(loanReadNote({ kind }, failed)).toBeNull()
    }
  })
})
