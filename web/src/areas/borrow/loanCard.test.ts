import { describe, expect, it, vi } from 'vitest'

import type { AmountFormat } from '@/areas/amountFormat'
import type { CollateralLeft } from '@/privateLending/collateralFigures'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import type { TermsPair } from '@/privateLending/lenderTerms'
import type {
  BorrowerAction,
  BorrowerStatus,
  OfferActionState,
  OfferTxState,
  OpenedOfferItem,
} from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { formatCollateralUnits, formatPrincipalUnits } from '@/utils/format'

import { item, TIP } from '../lend/testItems'
import {
  cardFooter,
  cardView,
  loanCard,
  loanTotals,
  newProposalCard,
  totalsLoanOf,
} from './loanCard'
import { dueLine } from './repay/repayFacts'

// The app's pair is `testItems`' assets: its items open, and one of another asset does not.
vi.mock('@/constants/network-config', () => ({
  NETWORK_CONFIG: {
    collateralAsset: { id: 'c'.repeat(64), decimals: 8, symbol: 'tL-BTC' },
    principalAsset: { id: 'd'.repeat(64), decimals: 3, symbol: 'TEST' },
    policyAssetSatsUnit: 'sats',
  },
}))

const PAIR_INFO: TermsPair = {
  principal: { id: 'a0'.repeat(32), decimals: 3, symbol: 'TEST' },
  collateral: { id: 'b0'.repeat(32), decimals: 8, symbol: 'tL-BTC' },
}

/** The borrower app's amounts, as `useAmountFormat` writes them in tL-BTC and in sats. */
const FMT: AmountFormat = {
  principal: units => `${formatPrincipalUnits(units, 3)} TEST`,
  collateral: units => `${formatCollateralUnits(units, 8)} tL-BTC`,
}
const SATS_FMT: AmountFormat = {
  ...FMT,
  collateral: units => `${formatCollateralUnits(units, 0)} tLsats`,
}

const tip = 100_000
const now = Date.UTC(2026, 11, 2, 12)
const terms = {
  principal: 5_000_000n,
  collateral: 8_500_000n,
  repayment: 5_086_300n,
  expiry: tip + 74 * 1440,
}
const unread: CollateralLeft = { kind: 'unread' }

/** The canvas's active loan: 2,500 of 15,295.90 TEST repaid, 12,795.90 TEST still owed. */
const activeLoan: LoanFigures = {
  loanOutpoint: `${'cd'.repeat(32)}:0`,
  installments: [{ outpoint: `${'ef'.repeat(32)}:2`, amount: 2_500_000n }],
  paid: 2_500_000n,
  remaining: 12_795_900n,
  collateral: 22_587_053n,
}

/**
 * The card of a loan with `status`, on the canvas's figures, Acme Capital's (or the lender's without
 * a `name`), at `tip`, its dates written in UTC.
 */
function card(
  status: BorrowerStatus | null,
  tipHeight = tip,
  { name = 'Acme Capital', loan }: { name?: string | null; loan?: LoanFigures } = {},
) {
  return loanCard(
    {
      status,
      terms,
      createdAt: tip - 10,
      aprBps: 700n,
      termDays: 90,
      ...(name === null ? {} : { name }),
      ...(loan === undefined ? {} : { loan }),
      tipHeight,
      nowMs: now,
      timeZone: 'UTC',
      collateral: unread,
    },
    PAIR_INFO,
    FMT,
  )
}

describe('loanCard', () => {
  it('writes a waiting proposal', () => {
    expect(card({ kind: 'waiting' })).toEqual({
      title: { kind: 'waiting', name: 'Acme Capital' },
      loanLine: '5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days.',
      lines: ['Sent 10 min ago'],
    })
  })

  it('asks to receive an accepted loan, and dates its repayment from its creation', () => {
    const accepted = card({ kind: 'accepted' })
    expect(accepted.title).toEqual({ kind: 'accepted', name: 'Acme Capital' })
    expect(accepted.pill).toEqual({ tone: 'good', text: 'Ready to receive' })
    expect(accepted.lines).toEqual([
      'Your 5,000 TEST is locked for you in the loan. Receive it to move it to your wallet.',
      'Repay 5,086.30 TEST by 14 February 2027.',
    ])
  })

  it('writes the principal with two decimals at least, the collateral without trailing zeros', () => {
    const active = loanCard(
      {
        status: { kind: 'active', blocksLeft: 74 * 1440, paid: 2_500_500n },
        terms: { ...terms, principal: 5_000_500n, collateral: 50_000_000n, repayment: 15_295_900n },
        loan: { ...activeLoan, paid: 2_500_500n, remaining: 12_795_400n },
        collateral: { kind: 'known', released: 10_000_000n, left: 40_000_000n },
        tipHeight: tip,
        nowMs: now,
      },
      PAIR_INFO,
      FMT,
    )
    expect(active.loanLine).toBe('5,000.50 TEST against 0.5 tL-BTC.')
    expect(active.owed).toMatchObject({
      owed: '12,795.40 TEST still owed',
      repaid: '2,500.50 of 15,295.90 TEST repaid',
    })
    expect(active.collateral).toEqual([
      { label: 'Collateral released', value: '0.1 tL-BTC' },
      { label: 'Still locked', value: '0.4 tL-BTC' },
    ])
    const repaid = loanCard(
      {
        status: { kind: 'repaid' },
        terms: { ...terms, collateral: 50_000_000n },
        tipHeight: tip,
        nowMs: now,
        collateral: unread,
      },
      PAIR_INFO,
      FMT,
    )
    expect(repaid.lines).toEqual([
      '5,086.30 TEST repaid in full. Your 0.5 tL-BTC came back to you.',
    ])
  })

  it('counts what an active loan still owes, and what it repaid of the whole', () => {
    const active = loanCard(
      {
        status: { kind: 'active', blocksLeft: 74 * 1440, paid: 2_500_000n },
        terms: { ...terms, collateral: 27_000_000n, repayment: 15_295_900n },
        loan: activeLoan,
        collateral: { kind: 'known', released: 4_412_947n, left: 22_587_053n },
        name: 'Acme Capital',
        tipHeight: tip,
        nowMs: now,
      },
      PAIR_INFO,
      FMT,
    )
    expect(active.title).toEqual({ kind: 'named', name: 'Acme Capital' })
    expect(active.pill).toEqual({ tone: 'neutral', text: 'Due in 74 days' })
    expect(active.loanLine).toBe('5,000 TEST against 0.27 tL-BTC.')
    expect(active.lines).toEqual([])
    expect(active.owed).toEqual({
      owed: '12,795.90 TEST still owed',
      repaid: '2,500 of 15,295.90 TEST repaid',
      ratio: 2_500_000 / 15_295_900,
    })
    expect(active.collateral).toEqual([
      { label: 'Collateral released', value: '0.04412947 tL-BTC' },
      { label: 'Still locked', value: '0.22587053 tL-BTC' },
    ])
  })

  // Handoff item 5: in sats, every collateral figure of the card is in sats.
  it('writes the collateral in sats when the borrower chose sats', () => {
    const source = {
      terms,
      aprBps: 700n,
      termDays: 90,
      tipHeight: tip,
      nowMs: now,
      collateral: { kind: 'known', released: 4_412_947n, left: 4_087_053n } as const,
    }
    const active = loanCard(
      { ...source, status: { kind: 'active', blocksLeft: 74 * 1440, paid: 0n } },
      PAIR_INFO,
      SATS_FMT,
    )
    expect(active.loanLine).toBe('5,000 TEST against 8,500,000 tLsats, at 7 % for 90 days.')
    expect(active.collateral).toEqual([
      { label: 'Collateral released', value: '4,412,947 tLsats' },
      { label: 'Still locked', value: '4,087,053 tLsats' },
    ])
    const repaid = loanCard({ ...source, status: { kind: 'repaid' } }, PAIR_INFO, SATS_FMT)
    expect(repaid.lines).toEqual([
      '5,086.30 TEST repaid in full. Your 8,500,000 tLsats came back to you.',
    ])
    // The same loan in tL-BTC.
    expect(loanCard({ ...source, status: { kind: 'repaid' } }, PAIR_INFO, FMT).loanLine).toBe(
      '5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days.',
    )
  })

  it('says nothing is due without a tip, and warns once a loan is overdue', () => {
    expect(card({ kind: 'active', blocksLeft: null }).pill).toBeUndefined()
    expect(card({ kind: 'active', blocksLeft: -2 * 1440 }).pill).toEqual({
      tone: 'warning',
      text: 'Overdue by 2 days',
    })
    expect(card({ kind: 'active', blocksLeft: 0 }).pill).toEqual({
      tone: 'warning',
      text: 'Overdue',
    })
    // Without the tip, no age and no date: the repayment is due by the expiry block.
    expect(card({ kind: 'waiting' }, 0).lines).toEqual([])
    expect(card({ kind: 'accepted' }, 0).lines).toEqual([
      'Your 5,000 TEST is locked for you in the loan. Receive it to move it to your wallet.',
      'Repay 5,086.30 TEST by block 206,560.',
    ])
  })

  // F13: past the expiry block, the card says the term is over and the lender can take the
  // collateral, on an accepted loan (its principal not received yet) as on an active one; on the
  // term's last day it gives the end as a time too.
  describe('by the tip, around the expiry', () => {
    const { expiry } = terms
    const locked =
      'Your 5,000 TEST is locked for you in the loan. Receive it to move it to your wallet.'
    const overdue = {
      before: 'Overdue: ',
      name: 'Acme Capital',
      after: ' can take the collateral now.',
    }

    it('dates an accepted loan’s repayment, with about what time on its last day', () => {
      const ready = { tone: 'good', text: 'Ready to receive' }
      expect(card({ kind: 'accepted' }, expiry - 1440)).toMatchObject({
        pill: ready,
        lines: [locked, 'Repay 5,086.30 TEST by 3 December 2026.'],
      })
      expect(card({ kind: 'accepted' }, expiry - 300)).toMatchObject({
        pill: ready,
        lines: [locked, 'Repay 5,086.30 TEST by about 17:00 on 2 December 2026.'],
      })
      // one block before the expiry
      expect(card({ kind: 'accepted' }, expiry - 1)).toMatchObject({
        pill: ready,
        lines: [locked, 'Repay 5,086.30 TEST by about 12:01 on 2 December 2026.'],
      })
      // the tip unknown: by the expiry block
      expect(card({ kind: 'accepted' }, 0)).toMatchObject({
        pill: ready,
        lines: [locked, 'Repay 5,086.30 TEST by block 206,560.'],
      })
    })

    it('says an accepted loan is overdue from its expiry block on, still to receive', () => {
      expect(card({ kind: 'accepted' }, expiry)).toEqual({
        title: { kind: 'accepted', name: 'Acme Capital' },
        pill: { tone: 'warning', text: 'Overdue' },
        loanLine: '5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days.',
        lines: [locked, overdue],
      })
      expect(card({ kind: 'accepted' }, expiry + 53)).toMatchObject({
        pill: { tone: 'warning', text: 'Overdue by 53 min' },
        lines: [locked, overdue],
      })
      expect(card({ kind: 'accepted' }, expiry + 53, { name: null }).lines).toEqual([
        locked,
        'Overdue: the lender can take the collateral now.',
      ])
    })

    it('counts down an active loan’s term in its pill, to the minute on its last day', () => {
      const due = (blocksLeft: number | null) =>
        card({ kind: 'active', blocksLeft }, blocksLeft === null ? 0 : expiry - blocksLeft, {
          loan: activeLoan,
        })
      expect(due(1440)).toMatchObject({
        pill: { tone: 'neutral', text: 'Due in 1 day' },
        lines: [],
      })
      expect(due(300)).toMatchObject({ pill: { tone: 'neutral', text: 'Due in 5 h' }, lines: [] })
      expect(due(1)).toMatchObject({ pill: { tone: 'neutral', text: 'Due in 1 min' }, lines: [] })
      // the tip unknown: no pill, and nothing said of the term
      expect(due(null).pill).toBeUndefined()
      expect(due(null).lines).toEqual([])
    })

    it('says an active loan is overdue from its expiry block on', () => {
      const due = (blocksLeft: number, options = {}) =>
        card({ kind: 'active', blocksLeft }, expiry - blocksLeft, {
          loan: activeLoan,
          ...options,
        })
      expect(due(0)).toMatchObject({ pill: { tone: 'warning', text: 'Overdue' }, lines: [overdue] })
      expect(due(-53)).toMatchObject({
        pill: { tone: 'warning', text: 'Overdue by 53 min' },
        lines: [overdue],
      })
      expect(due(-2 * 1440, { name: null }).lines).toEqual([
        'Overdue: the lender can take the collateral now.',
      ])
      // still read: what it owes, under the line
      expect(due(-53).owed).toMatchObject({ owed: '12,795.90 TEST still owed' })
      // before its read, the line first
      expect(card({ kind: 'active', blocksLeft: -53 }, expiry + 53).lines).toEqual([
        overdue,
        'Reading what this loan still owes…',
      ])
    })

    // One wording for overdue: the card's pill, accepted or active, is Repay's header.
    it('writes overdue as Repay does', () => {
      for (const blocksLeft of [0, -53, -2 * 1440]) {
        const header = dueLine(blocksLeft, now)
        expect(card({ kind: 'active', blocksLeft }, expiry - blocksLeft).pill?.text).toBe(header)
        expect(card({ kind: 'accepted' }, expiry - blocksLeft).pill?.text).toBe(header)
      }
    })
  })

  it('waits for an active loan’s read, never showing it as owing nothing', () => {
    const reading = card({ kind: 'active', blocksLeft: 74 * 1440 })
    expect(reading.owed).toBeUndefined()
    expect(reading.collateral).toBeUndefined()
    expect(reading.lines).toEqual(['Reading what this loan still owes…'])
    // A read that failed says so, never that it is still reading.
    const failed = loanCard(
      {
        status: { kind: 'active', blocksLeft: 74 * 1440 },
        terms,
        collateral: unread,
        loanError: 'The indexer did not answer.',
        tipHeight: tip,
        nowMs: now,
      },
      PAIR_INFO,
      FMT,
    )
    expect(failed.owed).toBeUndefined()
    expect(failed.lines).toEqual([
      'What this loan still owes could not be read: The indexer did not answer.',
    ])
    // Read, with a payment that does not open: nothing owed is shown, and the state's note says
    // why.
    const unknown = loanCard(
      {
        status: { kind: 'active', blocksLeft: 74 * 1440, paid: 0n },
        terms,
        loan: { ...activeLoan, paid: 0n, remaining: undefined },
        collateral: unread,
        tipHeight: tip,
        nowMs: now,
      },
      PAIR_INFO,
      FMT,
    )
    expect(unknown.owed).toBeUndefined()
    expect(unknown.lines).toEqual([])
  })

  it('closes a repaid, cancelled or liquidated loan in one line', () => {
    expect(card({ kind: 'repaid' })).toMatchObject({
      title: { kind: 'named', name: 'Acme Capital' },
      pill: { tone: 'neutral', text: 'Repaid' },
      lines: ['5,086.30 TEST repaid in full. Your 0.085 tL-BTC came back to you.'],
    })
    expect(card({ kind: 'cancelled' })).toMatchObject({
      pill: { tone: 'neutral', text: 'Cancelled' },
      lines: ['You cancelled it. Your 0.085 tL-BTC came back to you.'],
    })
    expect(card({ kind: 'collateralTaken' })).toMatchObject({
      pill: { tone: 'warning', text: 'Collateral taken' },
      lines: ['The term ended before the loan was repaid: the lender took the collateral.'],
    })
    expect(card({ kind: 'notAccepted' })).toMatchObject({
      pill: { tone: 'warning', text: 'Not accepted in time' },
      lines: [],
    })
    // Every card names its loan the same way.
    expect(card({ kind: 'repaid' }).loanLine).toBe(
      '5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days.',
    )
  })

  it('titles a loan without a directory name', () => {
    const nameless = (status: BorrowerStatus) =>
      loanCard({ status, terms, tipHeight: tip, nowMs: now, collateral: unread }, PAIR_INFO, FMT)
        .title
    expect(nameless({ kind: 'waiting' })).toEqual({ kind: 'waiting' })
    expect(nameless({ kind: 'accepted' })).toEqual({ kind: 'accepted' })
    expect(nameless({ kind: 'repaid' })).toEqual({ kind: 'named' })
  })

  // F4: a name is never an identity: every card shows the lender's key under its title, also a
  // card without a name, so two loans to unlisted keys, or a lookalike's, read apart.
  it("shows the lender's key on every card of an opened loan, named or not", () => {
    const key = 'lk1z62a34rmhv6twfwgp6d2cuzxq8crh0s9qphdteadp3357f22mznqxdwenk'
    const statuses: BorrowerStatus[] = [
      { kind: 'waiting' },
      { kind: 'accepted' },
      { kind: 'active', blocksLeft: 74 * 1440 },
      { kind: 'repaid' },
      { kind: 'collateralTaken' },
    ]
    for (const status of statuses) {
      for (const name of ['Acme Capital', undefined]) {
        const keyed = loanCard(
          {
            status,
            terms,
            lenderKey: key,
            ...(name === undefined ? {} : { name }),
            tipHeight: tip,
            nowMs: now,
            collateral: unread,
          },
          PAIR_INFO,
          FMT,
        )
        expect(keyed.lenderKey).toBe(key)
      }
    }
  })

  it('names a loan this wallet could not open, with why', () => {
    const note = 'Its terms could not be opened; retried on the next sync.'
    expect(
      loanCard(
        { status: null, tipHeight: tip, nowMs: now, collateral: unread, blockedNote: note },
        PAIR_INFO,
        FMT,
      ),
    ).toEqual({ title: { kind: 'unopened' }, lines: [note] })
  })
})

describe('loanTotals', () => {
  const active = (remaining: bigint | undefined) => ({
    status: { kind: 'active', blocksLeft: 100 } as const,
    principal: 10_000_000n,
    repayment: 15_295_900n,
    remaining,
    receive: false,
  })
  const accepted = (principal: bigint, repayment?: bigint) => ({
    status: { kind: 'accepted' } as const,
    principal,
    ...(repayment === undefined ? {} : { repayment }),
    receive: true,
  })
  const waiting = () => ({
    status: { kind: 'waiting' } as const,
    principal: 5_000_000n,
    repayment: 5_086_300n,
    receive: false,
  })

  // F6: an accepted loan's term runs from its creation, so its full repayment is owed already.
  it('totals what is owed, ready and waiting, and says when a loan is unread', () => {
    expect(
      loanTotals([active(12_795_900n), accepted(10_000_000n, 10_098_630n), waiting()], PAIR_INFO),
    ).toEqual([
      '22,894.53 TEST still owed',
      '10,000 TEST ready to receive',
      '1 proposal waiting for a lender',
    ])
    expect(loanTotals([active(12_795_900n), active(undefined)], PAIR_INFO)[0]).toBe(
      'At least 12,795.90 TEST still owed',
    )
    expect(loanTotals([], PAIR_INFO)).toEqual([])
  })

  it('counts an accepted loan by its full repayment, and says "At least" without one', () => {
    expect(loanTotals([accepted(10_000_000n, 10_098_630n)], PAIR_INFO)).toEqual([
      '10,098.63 TEST still owed',
      '10,000 TEST ready to receive',
    ])
    expect(loanTotals([active(12_795_900n), accepted(10_000_000n)], PAIR_INFO)[0]).toBe(
      'At least 12,795.90 TEST still owed',
    )
  })

  it('counts the principal of every loan whose card offers Receive, a liquidated one too', () => {
    const liquidated = {
      status: { kind: 'collateralTaken' } as const,
      principal: 7_000_000n,
      repayment: 7_100_000n,
      receive: true,
    }
    expect(loanTotals([liquidated], PAIR_INFO)).toEqual(['7,000 TEST ready to receive'])
    expect(loanTotals([accepted(10_000_000n, 10_098_630n), liquidated], PAIR_INFO)).toEqual([
      '10,098.63 TEST still owed',
      '17,000 TEST ready to receive',
    ])
  })

  it('never drops the debt of a loan that is not read yet', () => {
    expect(loanTotals([active(undefined)], PAIR_INFO)).toEqual(['At least 0 TEST still owed'])
    expect(
      loanTotals(
        [
          waiting(),
          waiting(),
          { status: { kind: 'repaid' } as const, principal: 1n, repayment: 2n, receive: false },
        ],
        PAIR_INFO,
      ),
    ).toEqual(['2 proposals waiting for a lender'])
  })
})

describe('totalsLoanOf', () => {
  const amounts = { principal: 10_000_000n, collateral: 8_500_000n }
  const own = (status: 'pending' | 'active') =>
    item(status, 1_000, amounts, false, { role: 'borrower' })
  /** `base`, accepted: its principal listed unspent, to receive. */
  const toReceive = (base: OpenedOfferItem): OpenedOfferItem => ({
    ...base,
    candidate: {
      ...base.candidate,
      utxos: [
        {
          utxo_type: 'principal',
          txid: base.txid,
          vout: 1,
          created_at_height: TIP - 10,
          spent_txid: null,
          spent_at_height: null,
        },
      ],
    },
  })
  /** `base` as a sync finds it when its terms do not open: verified, and still listed. */
  const unopened = (base: OpenedOfferItem): PrivateOfferItem => ({ ...base, terms: null })
  const read = own('active')
  const loans = new Map([[read.txid, activeLoan]])
  /** The totals over `items`, as the page counts them. */
  const totals = (items: PrivateOfferItem[]) =>
    loanTotals(
      items.flatMap(entry => totalsLoanOf(entry, TIP, loans.get(entry.txid)) ?? []),
      PAIR_INFO,
    )

  it('counts an active loan whose terms did not open as a debt of unknown size', () => {
    expect(totals([read])).toEqual(['12,795.90 TEST still owed'])
    expect(totals([read, unopened(own('active'))])).toEqual(['At least 12,795.90 TEST still owed'])
    expect(totals([unopened(own('active'))])).toEqual(['At least 0 TEST still owed'])
  })

  it('counts an accepted loan whose terms did not open as amounts of unknown size', () => {
    const accepted = toReceive(own('active'))
    // `item`'s repayment is its principal and 1 base unit.
    expect(totals([accepted])).toEqual([
      '10,000.001 TEST still owed',
      '10,000 TEST ready to receive',
    ])
    expect(totals([accepted, unopened(toReceive(own('active')))])).toEqual([
      'At least 10,000.001 TEST still owed',
      'At least 10,000 TEST ready to receive',
    ])
  })

  it('counts the principal a liquidated loan still offers to receive', () => {
    const liquidated = toReceive(item('liquidated', -10, amounts, false, { role: 'borrower' }))
    expect(totalsLoanOf(liquidated, TIP, undefined)).toMatchObject({ receive: true })
    expect(totals([liquidated])).toEqual(['10,000 TEST ready to receive'])
    // Its principal received: nothing.
    const received = item('liquidated', -10, amounts, false, { role: 'borrower' })
    expect(totals([received])).toEqual([])
  })

  it('counts a proposal whose terms did not open as waiting', () => {
    expect(totals([own('pending'), unopened(own('pending'))])).toEqual([
      '2 proposals waiting for a lender',
    ])
  })

  it('leaves out an invalid item, one the chain no longer shows, and one of another asset', () => {
    const base = own('active')
    const invalid: PrivateOfferItem = { ...base, result: 'invalid', code: 'bad', terms: null }
    const unlisted: PrivateOfferItem = { ...base, terms: null, candidate: null }
    const otherAsset: PrivateOfferItem = {
      ...base,
      terms: { ...base.terms, principalAsset: 'e'.repeat(64) },
    }
    for (const entry of [invalid, unlisted, otherAsset]) {
      expect(totalsLoanOf(entry, TIP, undefined)).toBeNull()
      expect(totals([read, entry])).toEqual(totals([read]))
    }
  })
})

describe('cardView', () => {
  const amounts = { principal: 1_000n, collateral: 10n }
  it('leaves out the note a closed card already says, with its amount', () => {
    expect(cardView(item('repaid', -10, amounts, false, { role: 'borrower' }), TIP)).toEqual({})
    expect(cardView(item('cancelled', 10, amounts, false, { role: 'borrower' }), TIP)).toEqual({})
  })

  // F13: an overdue accepted loan still offers Receive (October R14), and counts as ready to
  // receive.
  it('offers Receive on an accepted loan past its expiry', () => {
    const base = item('active', -53, amounts, false, { role: 'borrower' })
    const accepted: OpenedOfferItem = {
      ...base,
      candidate: {
        ...base.candidate,
        utxos: [
          {
            utxo_type: 'principal',
            txid: base.txid,
            vout: 1,
            created_at_height: TIP - 100,
            spent_txid: null,
            spent_at_height: null,
          },
        ],
      },
    }
    expect(cardView(accepted, TIP)).toEqual({ action: 'claimPrincipal' })
    expect(totalsLoanOf(accepted, TIP, undefined)).toMatchObject({
      status: { kind: 'accepted' },
      receive: true,
    })
  })
})

describe('cardFooter', () => {
  const opened = item('active', 1_000, { principal: 1_000n, collateral: 10n }, false, {
    role: 'borrower',
  })
  const saved = { txid: 'aa'.repeat(32) } as PrivateTxRecord
  const state = (
    button: OfferActionState<BorrowerAction>['button'],
    note: string | null = null,
  ): OfferActionState<BorrowerAction> => ({ note, isProcessing: false, button })

  it('links Repay and a saved payment to the Repay page, and opens the others', () => {
    expect(
      cardFooter(
        state({
          kind: 'open',
          action: 'repay',
          item: opened,
          label: 'Repay 5 TEST',
          variant: 'primary',
        }),
        null,
      ).action,
    ).toEqual({ kind: 'repay', label: 'Repay 5 TEST', variant: 'primary' })
    expect(
      cardFooter(
        state({
          kind: 'open',
          action: 'repay',
          item: opened,
          unsentTx: saved,
          label: 'Broadcast again',
          variant: 'secondary',
        }),
        null,
      ).action,
    ).toEqual({ kind: 'repay', label: 'Broadcast again', variant: 'secondary' })
    expect(
      cardFooter(
        state({
          kind: 'open',
          action: 'cancel',
          item: opened,
          label: 'Cancel and take collateral back',
          variant: 'danger-soft',
        }),
        null,
      ).action,
    ).toEqual({
      kind: 'open',
      action: 'cancel',
      item: opened,
      label: 'Cancel and take collateral back',
      variant: 'danger-soft',
    })
    // A saved cancellation is broadcast again from its dialog, never rebuilt.
    expect(
      cardFooter(
        state({
          kind: 'open',
          action: 'cancel',
          item: opened,
          unsentTx: saved,
          label: 'Broadcast again',
          variant: 'secondary',
        }),
        null,
      ).action,
    ).toMatchObject({ kind: 'open', action: 'cancel', unsentTx: saved })
    expect(
      cardFooter(
        state({ kind: 'discard', record: saved, label: 'Discard', variant: 'secondary' }),
        null,
      ).action,
    ).toEqual({ kind: 'discard', txid: saved.txid, label: 'Discard', variant: 'secondary' })
  })

  it('leaves out a note the card’s lines already say', () => {
    const blocked = 'The chain no longer shows this proposal confirmed.'
    expect(cardFooter(state(null, blocked), blocked).note).toBeNull()
    expect(
      cardFooter(state(null, 'Your transaction was signed but not broadcast.'), blocked).note,
    ).toBe('Your transaction was signed but not broadcast.')
  })
})

describe('newProposalCard', () => {
  const record = (fields: Partial<PrivateTxRecord>): OfferTxState<'private_create_offer'> => ({
    state: fields.broadcastStatus === 'built' ? 'unsent' : 'processing',
    record: {
      txid: 'bb'.repeat(32),
      kind: 'private_create_offer',
      offerTxid: 'bb'.repeat(32),
      confirmationStatus: 'processing',
      creationTerm: { loanExpirationTime: TIP + 30 * 1440 + 5, termDays: 30 },
      ...fields,
    } as PrivateTxRecord & { kind: 'private_create_offer' },
  })

  it('offers to broadcast a proposal not sent, while it can still count its days', () => {
    expect(newProposalCard(record({ broadcastStatus: 'built' }), TIP)).toEqual({
      pill: { tone: 'warning', text: 'Not sent' },
      note: 'It was signed but not sent.',
      action: 'broadcast',
      isProcessing: false,
    })
    expect(newProposalCard(record({ broadcastStatus: 'built' }), 0)).toMatchObject({
      note: 'It was signed but not sent. Waiting for the chain tip.',
      action: null,
    })
    expect(newProposalCard(record({ broadcastStatus: 'built' }), TIP + 10)).toMatchObject({
      action: 'discard',
    })
  })

  it('says a sent proposal waits for its confirmation, then for the wallet', () => {
    expect(newProposalCard(record({ broadcastStatus: 'broadcast' }), TIP)).toEqual({
      pill: { tone: 'neutral', text: 'Sending' },
      note: 'It waits for its confirmation.',
      action: null,
      isProcessing: true,
    })
    expect(
      newProposalCard(
        record({ broadcastStatus: 'broadcast', confirmationStatus: 'confirmed' }),
        TIP,
      ),
    ).toMatchObject({
      pill: { tone: 'neutral', text: 'Sent' },
      note: 'It is confirmed, and shows here with its lender once your wallet lists it.',
      isProcessing: false,
    })
  })
})
