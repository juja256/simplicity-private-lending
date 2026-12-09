import { describe, expect, it, vi } from 'vitest'

import type { PrivateCandidateDetails, PrivateOfferStatus } from '@/api/indexer/private'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'

import type { LoanFigures } from './hooks/useLoan'
import type { PrivateOfferItem } from './hooks/usePrivateOffers'
import { proposalExpiry, TERM_MARGIN_BLOCKS } from './lenderTerms'
import {
  blockedNote,
  borrowerActions,
  borrowerSendable,
  borrowerStatus,
  borrowerView,
  canStillAccept,
  checkCreationSendable,
  checkStillAcceptable,
  creationExpiredNote,
  creationSendable,
  displayStatus,
  dueText,
  expiryLabel,
  LENDER_ACTION_LABELS,
  type LenderAction,
  lenderSendable,
  lenderView,
  type OfferActions,
  offerActionState,
  offerTxState,
  type OpenedOfferItem,
} from './offerView'

const COLLATERAL = 'c0'.repeat(32)
const PRINCIPAL = 'd0'.repeat(32)

// The app's pair comes from the build settings; the rules here only compare asset ids with it.
vi.mock('@/constants/network-config', () => ({
  NETWORK_CONFIG: {
    collateralAsset: { id: 'c0'.repeat(32), decimals: 8, symbol: 'tL-BTC' },
    principalAsset: { id: 'd0'.repeat(32), decimals: 8, symbol: 'TEST' },
    policyAssetSatsUnit: 'sats',
  },
}))

const EXPIRY = 3_000_000
const TXID = 'ab'.repeat(32)

function pending(status: PrivateOfferStatus = 'pending'): OpenedOfferItem {
  const candidate = {
    creation_txid: TXID,
    status,
    created_at_height: EXPIRY - 30 * 1440,
    updated_at_height: EXPIRY - 30 * 1440,
    utxos: [
      {
        utxo_type: 'pending_offer',
        txid: TXID,
        vout: 3,
        created_at_height: EXPIRY - 30 * 1440,
        spent_txid: null,
        spent_at_height: null,
      },
    ],
  } as unknown as PrivateCandidateDetails
  return {
    txid: TXID,
    role: 'lender',
    result: 'verified',
    candidate,
    terms: {
      borrowerPublicKey: 'b'.repeat(64),
      borrowerKeyText: 'lk1borrower',
      lenderPublicKey: 'a'.repeat(64),
      lenderKeyText: 'lk1lender',
      collateralAsset: COLLATERAL,
      collateralAmount: 10n,
      principalAsset: PRINCIPAL,
      principalAmount: 1_000n,
      repaymentAmount: 1_100n,
      interest: 100n,
      loanExpirationTime: EXPIRY,
      borrowerNft: 'e'.repeat(64),
      lenderNft: 'f'.repeat(64),
    },
  }
}

function unsentAcceptance(item: PrivateOfferItem): PrivateTxRecord {
  return unsent(item, 'private_accept_offer')
}

function unsent(item: PrivateOfferItem, kind: PrivateTxRecord['kind']): PrivateTxRecord {
  return {
    txid: 'cd'.repeat(32),
    kind,
    walletScriptPubkey: '0014' + '00'.repeat(20),
    offerTxid: item.txid,
    txHex: '00',
    broadcastStatus: 'built',
    confirmationStatus: 'processing',
    confirmations: null,
    createdAt: 1,
    updatedAt: 1,
  }
}

const PROPOSAL_ACTIONS: OfferActions<LenderAction, 'private_accept_offer'> = {
  labels: LENDER_ACTION_LABELS,
  danger: 'liquidate',
  actionOfKind: { private_accept_offer: 'accept' },
}

/** The proposals page's state of `item` at `tip`, with `txs` saved in this browser. */
function proposalState(item: OpenedOfferItem, tip: number, txs: PrivateTxRecord[] = []) {
  return offerActionState(
    txs,
    item,
    PROPOSAL_ACTIONS,
    opened => lenderView(opened, tip),
    lenderSendable(tip),
  )
}

describe('the acceptance window', () => {
  it('is open while the tip is known and below the expiry', () => {
    const { terms } = pending()
    expect(canStillAccept(terms, EXPIRY - 1)).toBe(true)
    expect(canStillAccept(terms, EXPIRY)).toBe(false)
    expect(canStillAccept(terms, EXPIRY + 1)).toBe(false)
    expect(canStillAccept(terms, 0)).toBe(false)
  })

  it('refuses a build or a broadcast at or past the expiry, or with the tip unknown', () => {
    const { terms } = pending()
    expect(() => checkStillAcceptable(terms, EXPIRY - 1)).not.toThrow()
    expect(() => checkStillAcceptable(terms, EXPIRY)).toThrow('Its term has passed.')
    expect(() => checkStillAcceptable(terms, EXPIRY + 5)).toThrow('Its term has passed.')
    expect(() => checkStillAcceptable(terms, 0)).toThrow('The chain tip is not known')
  })
})

describe('lenderView of a pending proposal', () => {
  it('offers Review before the expiry', () => {
    expect(lenderView(pending(), EXPIRY - 1)).toEqual({ action: 'accept' })
  })

  it('offers nothing while the tip is unknown', () => {
    expect(lenderView(pending(), 0)).toEqual({ note: 'Waiting for the chain tip.' })
  })

  it('offers nothing once its term has passed, from the expiry block on', () => {
    expect(lenderView(pending(), EXPIRY)).toEqual({ note: 'Its term has passed.' })
    expect(lenderView(pending(), EXPIRY + 1)).toEqual({ note: 'Its term has passed.' })
  })
})

describe('offerActionState of a proposal', () => {
  it('reviews a live proposal', () => {
    const item = pending()
    expect(proposalState(item, EXPIRY - 1).button).toMatchObject({
      kind: 'open',
      action: 'accept',
      label: 'Review',
    })
  })

  it('broadcasts an unsent acceptance again before the expiry', () => {
    const item = pending()
    const record = unsentAcceptance(item)
    expect(proposalState(item, EXPIRY - 1, [record]).button).toMatchObject({
      kind: 'open',
      action: 'accept',
      unsentTx: record,
      label: 'Broadcast again',
    })
  })

  it('only discards an unsent acceptance once the term has passed', () => {
    const item = pending()
    const record = unsentAcceptance(item)
    for (const tip of [EXPIRY, EXPIRY + 1]) {
      const state = proposalState(item, tip, [record])
      expect(state.button).toEqual({
        kind: 'discard',
        record,
        label: 'Discard',
        variant: 'secondary',
      })
      expect(state.note).toContain('can no longer be sent')
    }
  })

  it('offers nothing for an unsent acceptance while the tip is unknown', () => {
    const item = pending()
    const state = proposalState(item, 0, [unsentAcceptance(item)])
    expect(state.button).toBeNull()
    expect(state.note).toContain('Waiting for the chain tip.')
  })
})

const CLAIM_TXID = '12'.repeat(32)
const ACCEPT_TXID = '34'.repeat(32)

function utxo(type: string, txid: string, vout: number, spentTxid: string | null = null) {
  return {
    utxo_type: type,
    txid,
    vout,
    created_at_height: EXPIRY - 30 * 1440,
    spent_txid: spentTxid,
    spent_at_height: spentTxid === null ? null : EXPIRY - 29 * 1440,
  }
}

/** The borrower's own offer in `status`, with the UTXOs the indexer lists for it. */
function own(status: PrivateOfferStatus, utxos: ReturnType<typeof utxo>[]): OpenedOfferItem {
  const item = pending(status)
  return {
    ...item,
    role: 'borrower',
    candidate: { ...item.candidate, status, utxos } as unknown as PrivateCandidateDetails,
  }
}

const OPEN = [utxo('pending_offer', TXID, 3)]
/** Accepted: the pending offer spent, the principal waiting at its lock. */
const ACCEPTED = [
  utxo('pending_offer', TXID, 3, ACCEPT_TXID),
  utxo('active_offer', ACCEPT_TXID, 0),
  utxo('principal', ACCEPT_TXID, 1),
]
/** Accepted, and the borrower received the principal. */
const RECEIVED = [
  utxo('pending_offer', TXID, 3, ACCEPT_TXID),
  utxo('active_offer', ACCEPT_TXID, 0),
  utxo('principal', ACCEPT_TXID, 1, CLAIM_TXID),
]

const AMOUNTS = { receive: '1,000 TEST', repay: '1,100 TEST' }

/** My loans' state of `item` at `tip`, with `txs` saved in this browser. */
function loanState(item: OpenedOfferItem, tip: number, txs: PrivateTxRecord[] = []) {
  return offerActionState(txs, item, borrowerActions(AMOUNTS), opened => borrowerView(opened, tip))
}

describe("the borrower's loans", () => {
  it('waits for the lender, with Cancel, while the proposal can be accepted', () => {
    const item = own('pending', OPEN)
    expect(borrowerStatus(item, EXPIRY - 1)).toEqual({ kind: 'waiting' })
    expect(borrowerStatus(item, 0)).toEqual({ kind: 'waiting' })
    expect(loanState(item, EXPIRY - 1).button).toMatchObject({
      kind: 'open',
      action: 'cancel',
      label: 'Cancel and take collateral back',
      variant: 'danger-soft',
    })
  })

  it('says a proposal was not accepted in time, and still cancels it', () => {
    const item = own('pending', OPEN)
    expect(borrowerStatus(item, EXPIRY)).toEqual({ kind: 'notAccepted' })
    const state = loanState(item, EXPIRY + 1)
    expect(state.button).toMatchObject({
      action: 'cancel',
      label: 'Cancel and take collateral back',
    })
    expect(state.note).toContain('Cancel it to take your collateral back')
  })

  it('receives the principal once the lender accepted', () => {
    const item = own('active', ACCEPTED)
    expect(borrowerStatus(item, EXPIRY - 1)).toEqual({ kind: 'accepted' })
    expect(loanState(item, EXPIRY - 1).button).toMatchObject({
      action: 'claimPrincipal',
      label: 'Receive 1,000 TEST',
      variant: 'primary',
    })
  })

  it('repays an active loan once the principal was received, with the days left', () => {
    const item = own('active', RECEIVED)
    expect(borrowerStatus(item, EXPIRY - 12 * 1440)).toEqual({
      kind: 'active',
      blocksLeft: 12 * 1440,
    })
    expect(borrowerStatus(item, 0)).toEqual({ kind: 'active', blocksLeft: null })
    expect(loanState(item, EXPIRY - 1).button).toMatchObject({
      action: 'repay',
      label: 'Repay 1,100 TEST',
    })
    // Past the expiry, still Repay: the card's own line says the term is over (`loanCard`).
    expect(loanState(item, EXPIRY + 1).button).toMatchObject({ action: 'repay' })
    expect(loanState(item, EXPIRY + 1).note).toBeUndefined()
  })

  it('never repays without evidence that the principal was received', () => {
    // The indexer omits the principal: no claim is known, and a repayment would burn its key.
    const item = own('active', ACCEPTED.slice(0, 2))
    const state = loanState(item, EXPIRY - 1)
    expect(state.button).toBeNull()
    expect(state.note).toContain('cannot be repaid yet')
  })

  it('names how each loan ended', () => {
    expect(borrowerStatus(own('repaid', []), EXPIRY)).toEqual({ kind: 'repaid' })
    expect(borrowerStatus(own('cancelled', []), EXPIRY)).toEqual({ kind: 'cancelled' })
    expect(borrowerStatus(own('liquidated', RECEIVED), EXPIRY)).toEqual({
      kind: 'collateralTaken',
    })
  })

  it('still receives the principal of a loan whose collateral was taken', () => {
    const state = loanState(own('liquidated', ACCEPTED), EXPIRY + 1)
    expect(state.button).toMatchObject({ action: 'claimPrincipal', label: 'Receive 1,000 TEST' })
  })

  it('broadcasts an unsent transaction again, whatever the tip', () => {
    const item = own('pending', OPEN)
    const record = unsent(item, 'private_cancel_offer')
    for (const tip of [0, EXPIRY + 1]) {
      expect(loanState(item, tip, [record]).button).toMatchObject({
        kind: 'open',
        action: 'cancel',
        unsentTx: record,
        label: 'Broadcast again',
      })
    }
  })

  it('offers nothing while its transaction waits for confirmation', () => {
    const item = own('active', ACCEPTED)
    const record = { ...unsent(item, 'private_claim_principal'), broadcastStatus: 'broadcast' }
    const state = loanState(item, EXPIRY - 1, [record as PrivateTxRecord])
    expect(state.isProcessing).toBe(true)
    expect(state.button).toBeNull()
  })

  it('writes when a loan is due', () => {
    expect(dueText(12 * 1440)).toBe('due in 12 days')
    expect(dueText(90)).toBe('due in 1 h')
    // From the expiry block on, the lender can take the collateral (`borrowerTermEnded`).
    expect(dueText(0)).toBe('overdue')
    expect(dueText(-53)).toBe('overdue by 53 min')
    expect(dueText(-2 * 1440)).toBe('overdue by 2 days')
  })
})

const INSTALLMENT_TXID = '56'.repeat(32)
const INSTALLMENT_CLAIM_TXID = '9a'.repeat(32)
const CLOSE_TXID = 'bc'.repeat(32)
const FINAL_CLAIM_TXID = 'de'.repeat(32)
const INSTALLMENT = `${INSTALLMENT_TXID}:2`

/** Received, then an installment: the loan moved to its output 1, the installment at output 2. */
const PAID_ONCE = [
  utxo('pending_offer', TXID, 3, ACCEPT_TXID),
  utxo('active_offer', ACCEPT_TXID, 0, INSTALLMENT_TXID),
  utxo('principal', ACCEPT_TXID, 1, CLAIM_TXID),
  utxo('active_offer', INSTALLMENT_TXID, 1),
  utxo('installment', INSTALLMENT_TXID, 2),
]

/** The loan's figures after `installments`, as `useLoan` reads them. */
function figures(
  installments: { outpoint: string; amount: bigint | undefined }[],
  remaining: bigint | undefined,
  loanOutpoint = `${INSTALLMENT_TXID}:1`,
): LoanFigures {
  return {
    loanOutpoint,
    installments,
    paid: installments.reduce((sum, { amount }) => sum + (amount ?? 0n), 0n),
    remaining,
  }
}

/** My loans' state of `item` at `tip` with its loan's figures, as the page computes it. */
function paidLoanState(
  item: OpenedOfferItem,
  tip: number,
  loan: LoanFigures | undefined,
  txs: PrivateTxRecord[] = [],
) {
  return offerActionState(
    txs,
    item,
    borrowerActions(AMOUNTS),
    opened => borrowerView(opened, tip, loan),
    borrowerSendable(tip),
  )
}

describe("the borrower's installments", () => {
  it('shows what was repaid of the repayment, and repays the rest', () => {
    const item = own('active', PAID_ONCE)
    const loan = figures([{ outpoint: INSTALLMENT, amount: 30_000n }], 80_000n)
    expect(borrowerStatus(item, EXPIRY - 12 * 1440, loan)).toEqual({
      kind: 'active',
      blocksLeft: 12 * 1440,
      paid: 30_000n,
    })
    expect(paidLoanState(item, EXPIRY - 1, loan).button).toMatchObject({
      kind: 'open',
      action: 'repay',
    })
  })

  // F13: the card's own line says when the term is over and the lender can take the collateral
  // (`loanCard`), so the view adds no note of its own: Repay stays offered, the full repayment
  // taking the collateral back at any time.
  it('offers Repay before and after the expiry, with no note of the term', () => {
    const item = own('active', PAID_ONCE)
    const loan = figures([{ outpoint: INSTALLMENT, amount: 30_000n }], 80_000n)
    for (const tip of [EXPIRY - 1, EXPIRY, EXPIRY + 1, 0]) {
      expect(borrowerView(item, tip, loan)).toEqual({ action: 'repay' })
    }
  })

  it('offers no repayment while what is owed cannot be read', () => {
    const item = own('active', PAID_ONCE)
    const loan = figures([{ outpoint: INSTALLMENT, amount: undefined }], undefined)
    const state = paidLoanState(item, EXPIRY - 1, loan)
    expect(state.button).toBeNull()
    expect(state.note).toContain('does not open with your key')
  })

  // Review focus 5: a retried installment is broadcast again as saved, or discarded; never built
  // a second time, which could reuse its range proof's nonce.
  it('gives an unsent installment only "Broadcast again", or "Discard" once the term ended', () => {
    const item = own('active', PAID_ONCE)
    const loan = figures([{ outpoint: INSTALLMENT, amount: 30_000n }], 80_000n)
    const record = unsent(item, 'private_installment')
    for (const tip of [EXPIRY - 1440, EXPIRY - 1]) {
      expect(paidLoanState(item, tip, loan, [record]).button).toEqual({
        kind: 'open',
        action: 'repay',
        item,
        unsentTx: record,
        label: 'Broadcast again',
        variant: 'secondary',
      })
    }
    // at the expiry the lender can liquidate and keep it: it is no longer sent
    for (const tip of [EXPIRY, EXPIRY + 1]) {
      const state = paidLoanState(item, tip, loan, [record])
      expect(state.button).toEqual({
        kind: 'discard',
        record,
        label: 'Discard',
        variant: 'secondary',
      })
      expect(state.note).toContain('can no longer be sent')
    }
    // while the tip is unknown, neither
    expect(paidLoanState(item, 0, loan, [record]).button).toBeNull()
  })
})

const LOAN_ACTIONS: OfferActions<
  LenderAction,
  'private_claim_installments' | 'private_claim_repayment' | 'private_liquidate_offer'
> = {
  labels: LENDER_ACTION_LABELS,
  danger: 'liquidate',
  actionOfKind: {
    private_claim_installments: 'claimInstallments',
    private_claim_repayment: 'claimRepayment',
    private_liquidate_offer: 'liquidate',
  },
}

// F3: a card held "Your transaction waits for its confirmation." until the transaction's second
// block. It moves on once the transaction is confirmed and the indexer's view of the offer, which
// the card's next action reads, shows it: both refetch on the block that confirms it.
describe('a transaction this browser sent', () => {
  const WAITS = 'Your transaction waits for its confirmation.'
  const loan = figures([{ outpoint: INSTALLMENT, amount: 30_000n }], 80_000n)
  /** The installment of `PAID_ONCE`, as this browser saved and broadcast it. */
  function sentInstallment(fields: Partial<PrivateTxRecord> = {}): PrivateTxRecord {
    return {
      ...unsent(own('active', RECEIVED), 'private_installment'),
      txid: INSTALLMENT_TXID,
      broadcastStatus: 'broadcast',
      ...fields,
    }
  }
  const confirmed = { confirmationStatus: 'confirmed', confirmations: 1 } as const

  it('holds the card while no block confirms it, even when the indexer lists it', () => {
    for (const utxos of [RECEIVED, PAID_ONCE]) {
      const state = paidLoanState(own('active', utxos), EXPIRY - 1, loan, [sentInstallment()])
      expect(state).toEqual({ note: WAITS, isProcessing: true, button: null })
    }
  })

  it('holds the card once confirmed while the indexer still lists the loan before it', () => {
    const state = paidLoanState(own('active', RECEIVED), EXPIRY - 1, loan, [
      sentInstallment(confirmed),
    ])
    expect(state).toEqual({ note: WAITS, isProcessing: true, button: null })
  })

  it('offers Repay again once it is confirmed and the indexer lists it, a block before final', () => {
    const state = paidLoanState(own('active', PAID_ONCE), EXPIRY - 1, loan, [
      sentInstallment(confirmed),
    ])
    expect(state.isProcessing).toBe(false)
    expect(state.button).toMatchObject({ kind: 'open', action: 'repay' })
  })

  it('moves on once final, even when the indexer never lists it', () => {
    const state = paidLoanState(own('active', RECEIVED), EXPIRY - 1, loan, [
      sentInstallment({ confirmationStatus: 'finalized', confirmations: 2 }),
    ])
    expect(state.isProcessing).toBe(false)
  })

  it('counts a UTXO the transaction spent as listed, as a cancellation only spends', () => {
    const CANCEL_TXID = '78'.repeat(32)
    const cancelled = own('cancelled', [utxo('pending_offer', TXID, 3, CANCEL_TXID)])
    const record: PrivateTxRecord = {
      ...unsent(cancelled, 'private_cancel_offer'),
      txid: CANCEL_TXID,
      broadcastStatus: 'broadcast',
      ...confirmed,
    }
    const kinds = ['private_cancel_offer'] as const
    expect(offerTxState([record], TXID, kinds, cancelled.candidate)).toBeNull()
    // The indexer still lists the proposal open, or the caller has no candidate: until final.
    expect(offerTxState([record], TXID, kinds, own('pending', OPEN).candidate)).toMatchObject({
      state: 'processing',
    })
    expect(offerTxState([record], TXID, kinds)).toMatchObject({ state: 'processing' })
  })
})

/** The lender's side of `own(status, utxos)`. */
function lent(status: PrivateOfferStatus, utxos: ReturnType<typeof utxo>[]): OpenedOfferItem {
  return { ...own(status, utxos), role: 'lender' }
}

/** The loan book's state of `item` at `tip` with its loan's figures. */
function bookState(item: OpenedOfferItem, tip: number, loan?: LoanFigures) {
  return offerActionState(
    [],
    item,
    LOAN_ACTIONS,
    opened => lenderView(opened, tip, loan),
    lenderSendable(tip),
  )
}

describe("the lender's installments and claims", () => {
  it('claims an unclaimed installment that opens', () => {
    const item = lent('active', PAID_ONCE)
    const loan = figures([{ outpoint: INSTALLMENT, amount: 30_000n }], 80_000n)
    expect(lenderView(item, EXPIRY - 1, loan).action).toBe('claimInstallments')
    expect(bookState(item, EXPIRY - 1, loan).button).toMatchObject({
      kind: 'open',
      action: 'claimInstallments',
      label: 'Claim',
      variant: 'primary',
    })
  })

  it('claims no installment that does not open, is claimed already, or is not read yet', () => {
    const unopened = figures([{ outpoint: INSTALLMENT, amount: undefined }], undefined)
    expect(lenderView(lent('active', PAID_ONCE), EXPIRY - 1, unopened).action).toBeUndefined()
    expect(lenderView(lent('active', PAID_ONCE), EXPIRY - 1, undefined).action).toBeUndefined()
    const claimed = PAID_ONCE.map(entry =>
      entry.utxo_type === 'installment'
        ? utxo('installment', INSTALLMENT_TXID, 2, INSTALLMENT_CLAIM_TXID)
        : entry,
    )
    const loan = figures([{ outpoint: INSTALLMENT, amount: 30_000n }], 80_000n)
    expect(lenderView(lent('active', claimed), EXPIRY - 1, loan)).toEqual({
      note: 'Liquidation opens after block 3,000,000.',
    })
  })

  it('liquidates past the expiry, which sweeps the installments, rather than claiming them', () => {
    const loan = figures([{ outpoint: INSTALLMENT, amount: 30_000n }], 80_000n)
    expect(bookState(lent('active', PAID_ONCE), EXPIRY + 1, loan).button).toMatchObject({
      action: 'liquidate',
      label: 'Liquidate',
      variant: 'danger-soft',
    })
  })

  // Decision 2: the sweep after a full repayment, and `claimed` once it ran.
  it('claims the repayment after a full repayment, then shows the loan claimed', () => {
    const closed = [
      ...PAID_ONCE.slice(0, 3),
      utxo('active_offer', INSTALLMENT_TXID, 1, CLOSE_TXID),
      utxo('installment', INSTALLMENT_TXID, 2),
      utxo('repayment', CLOSE_TXID, 1),
    ]
    const repaid = lent('repaid', closed)
    expect(displayStatus(repaid.candidate)).toBe('repaid')
    expect(bookState(repaid, EXPIRY + 1).button).toMatchObject({
      action: 'claimRepayment',
      label: 'Claim repayment',
    })
    const swept = closed.map(entry =>
      entry.utxo_type === 'installment' || entry.utxo_type === 'repayment'
        ? utxo(entry.utxo_type, entry.txid, entry.vout, FINAL_CLAIM_TXID)
        : entry,
    )
    const claimed = lent('repaid', swept)
    expect(displayStatus(claimed.candidate)).toBe('claimed')
    expect(bookState(claimed, EXPIRY + 1).button).toBeNull()
  })

  it('labels an action by its item, and draws the danger action in the variant asked for', () => {
    const loan = figures([{ outpoint: INSTALLMENT, amount: 30_000n }], 80_000n)
    const named: typeof LOAN_ACTIONS = {
      ...LOAN_ACTIONS,
      labelOf: (action, item) =>
        action === 'claimInstallments' && item.txid === TXID
          ? 'Claim 4 TEST'
          : LENDER_ACTION_LABELS[action],
      dangerVariant: 'danger',
    }
    const state = (item: OpenedOfferItem, tip: number, actions: typeof LOAN_ACTIONS) =>
      offerActionState([], item, actions, opened => lenderView(opened, tip, loan))
    const claim = state(lent('active', PAID_ONCE), EXPIRY - 1, named).button
    expect(claim).toMatchObject({ action: 'claimInstallments', label: 'Claim 4 TEST' })
    expect(claim?.variant).toBe('primary')
    const liquidate = state(lent('active', PAID_ONCE), EXPIRY + 1, named).button
    expect(liquidate).toMatchObject({ action: 'liquidate', label: 'Liquidate', variant: 'danger' })
    // without either, today's labels and 'danger-soft'
    expect(state(lent('active', PAID_ONCE), EXPIRY - 1, LOAN_ACTIONS).button).toMatchObject({
      label: 'Claim',
      variant: 'primary',
    })
    expect(state(lent('active', PAID_ONCE), EXPIRY + 1, LOAN_ACTIONS).button).toMatchObject({
      label: 'Liquidate',
      variant: 'danger-soft',
    })
  })

  it('broadcasts an unsent installment claim again', () => {
    const item = lent('active', PAID_ONCE)
    const record = unsent(item, 'private_claim_installments')
    const state = offerActionState([record], item, LOAN_ACTIONS, opened =>
      lenderView(opened, EXPIRY - 1),
    )
    expect(state.button).toMatchObject({
      action: 'claimInstallments',
      unsentTx: record,
      label: 'Broadcast again',
    })
  })
})

describe("the borrower's saved creation", () => {
  const tip = 2_000_000
  const termDays = 30
  const term = { loanExpirationTime: proposalExpiry(tip, termDays), termDays }

  it('is sent while a confirmation in the next block counts the days chosen', () => {
    expect(creationSendable(term, tip)).toBe('yes')
    // The last tip whose next block is within the margin.
    expect(creationSendable(term, tip + TERM_MARGIN_BLOCKS - 1)).toBe('yes')
    expect(() => checkCreationSendable(term, tip + TERM_MARGIN_BLOCKS - 1)).not.toThrow()
  })

  it('is refused once it would count a day less, and past its expiry', () => {
    expect(creationSendable(term, tip + TERM_MARGIN_BLOCKS)).toBe('expired')
    expect(creationSendable(term, term.loanExpirationTime + 1)).toBe('expired')
    expect(() => checkCreationSendable(term, tip + TERM_MARGIN_BLOCKS)).toThrow(
      'Not sent. The chain moved on since it was signed: sent now, it would run fewer days than ' +
        'you chose. Discard it and propose again.',
    )
  })

  it('is refused without its term, which cannot be checked', () => {
    expect(creationSendable(undefined, tip)).toBe('expired')
    expect(creationExpiredNote(undefined)).toBe(
      'It was saved without its term, so it cannot be checked before it is sent.',
    )
    expect(() => checkCreationSendable(undefined, tip)).toThrow('saved without its term')
  })

  it('waits while the tip is unknown', () => {
    expect(creationSendable(term, 0)).toBe('unknown')
    expect(() => checkCreationSendable(term, 0)).toThrow('The chain tip is not known')
  })
})

describe('offerTxState', () => {
  it("ignores a coin split, saved under its own txid, which is no offer's", () => {
    const item = own('pending', OPEN)
    const splitTxid = 'ef'.repeat(32)
    const unsentSplit: PrivateTxRecord = {
      ...unsent(item, 'private_split_coins'),
      txid: splitTxid,
      offerTxid: splitTxid,
    }
    const sentSplit: PrivateTxRecord = { ...unsentSplit, broadcastStatus: 'broadcast' }
    const kindLists: PrivateTxRecord['kind'][][] = [
      ['private_create_offer'],
      ['private_cancel_offer', 'private_claim_principal'],
      ['private_split_coins'],
    ]
    for (const split of [unsentSplit, sentSplit]) {
      for (const kinds of kindLists) {
        expect(offerTxState([split], item.txid, kinds)).toEqual(offerTxState([], item.txid, kinds))
      }
    }
  })
})

describe('blockedNote', () => {
  it('names the bounds of release for an offer the lender must refuse, not a failed check', () => {
    const invalid = (code: string) =>
      ({
        txid: TXID,
        role: 'lender',
        result: 'invalid',
        code,
        candidate: null,
        terms: null,
      }) as PrivateOfferItem
    expect(blockedNote(invalid('out-of-bounds'))).toBe(
      'Its collateral or its repayment is outside what a lender can accept: no action is possible.',
    )
    expect(blockedNote(invalid('address-mismatch'))).toBe(
      'It failed verification: no action is possible.',
    )
  })

  it("names where an offer's tracking is missing: the chain for the borrower, the indexer for the lender", () => {
    const untracked = (role: 'borrower' | 'lender'): PrivateOfferItem => ({
      ...pending(),
      role,
      candidate: null,
    })
    expect(blockedNote(untracked('borrower'))).toBe(
      'The chain no longer shows this proposal confirmed.',
    )
    expect(blockedNote(untracked('lender'))).toBe('The indexer no longer lists this proposal.')
  })
})

describe('borrowerView, without a receipt of the principal', () => {
  it('says the chain shows none, never the indexer', () => {
    const item = own('active', [
      utxo('pending_offer', TXID, 3, ACCEPT_TXID),
      utxo('active_offer', ACCEPT_TXID, 0),
    ])
    expect(borrowerView(item, EXPIRY - 1440).note).toBe(
      'The chain shows no receipt of your principal, so the loan cannot be repaid yet.',
    )
  })
})

describe('expiryLabel', () => {
  it('groups the expiry block, with the term left while the offer is live and the tip known', () => {
    // F12: dialogs wrote "#2685018"; pages "block 2,685,018".
    expect(expiryLabel(2_685_018, 'pending', 2_684_838)).toBe('2,685,018 (~3h)')
    expect(expiryLabel(2_685_018, 'active', 0)).toBe('2,685,018')
    expect(expiryLabel(2_685_018, 'repaid', 2_684_838)).toBe('2,685,018')
  })
})
