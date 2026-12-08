import { describe, expect, it } from 'vitest'

import type { DirectoryEntry } from '@/api/indexer/private'
import { lendReviewPath } from '@/constants/routes'
import type { OwnEntry } from '@/privateLending/hooks/useDirectory'
import { BLOCKS_PER_DAY, type PairTermsInput, type TermsPair } from '@/privateLending/lenderTerms'
import type { LenderAction, OfferActionState, OpenedOfferItem } from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { formatCollateralUnits, formatPrincipalUnits } from '@/utils/format'

import type { AmountFormat } from '../amountFormat'
import type { ProposalFigures } from './proposalFigures'
import { ownTermsView, proposalRows, proposalsHeading, type ProposalSource } from './proposalRows'
import { item, TIP } from './testItems'

const fmt: AmountFormat = {
  principal: units => `${formatPrincipalUnits(units, 8)} USDt`,
  collateral: units => `${formatCollateralUnits(units, 8)} L-BTC`,
}

const pair: TermsPair = {
  collateral: { id: 'c'.repeat(64), decimals: 8, symbol: 'L-BTC' },
  principal: { id: 'd'.repeat(64), decimals: 8, symbol: 'USDt' },
}

const context = { tipHeight: TIP, checkFailed: false, pair, fmt }

/** The canvas's loan: 5,000 USDt against 0.085 L-BTC for 90 days at 7 %. */
const FIGURES: ProposalFigures = {
  termBlocks: 90 * BLOCKS_PER_DAY,
  aprBps: 700n,
  principalPerCollateral: 5_882_352_941_176n,
  verdict: { kind: 'within' },
}

/** A pending proposal of the canvas's amounts, listed by the indexer at `listedAt`. */
function proposal(listedAt = TIP - 10): OpenedOfferItem {
  const base = item('pending', 90 * BLOCKS_PER_DAY, {
    principal: 500_000_000_000n,
    collateral: 8_500_000n,
  })
  return { ...base, candidate: { ...base.candidate, created_at_height: listedAt } }
}

function review(opened: OpenedOfferItem): OfferActionState<LenderAction> {
  return {
    note: null,
    isProcessing: false,
    button: { kind: 'open', action: 'accept', item: opened, label: 'Review', variant: 'primary' },
  }
}

function source(opened: OpenedOfferItem, overrides: Partial<ProposalSource> = {}): ProposalSource {
  return {
    item: opened,
    figures: FIGURES,
    creationHeight: { kind: 'confirmed', height: opened.candidate.created_at_height },
    borrowerName: undefined,
    state: review(opened),
    ...overrides,
  }
}

describe('proposalsHeading', () => {
  it('titles Proposals with the proposals that wait', () => {
    expect(proposalsHeading(0)).toBe('No proposals wait for you')
    expect(proposalsHeading(1)).toBe('1 proposal waits for you')
    expect(proposalsHeading(3)).toBe('3 proposals wait for you')
  })
})

describe('proposalRows', () => {
  it("writes a proposal's row: the borrower, when it arrived, its figures, its badges and Review", () => {
    const opened = proposal(TIP - 10)
    const [row] = proposalRows([source(opened, { borrowerName: 'Bob' })], context)
    expect(row).toEqual({
      id: opened.txid,
      borrower: { keyText: 'lk1borrower', name: 'Bob' },
      received: '10 min ago',
      receivedTitle: `Block #${TIP - 10}, as the indexer reports it`,
      principal: '5,000 USDt',
      collateral: '0.085 L-BTC',
      // 58,823.52941176 with two decimals, rounded up.
      perCollateral: '58,823.53 USDt',
      apr: '7 %',
      term: '90 days',
      termTitle: `Expires at block #${opened.terms.loanExpirationTime}`,
      badges: [{ tone: 'good', text: 'Within' }],
      action: {
        kind: 'link',
        to: lendReviewPath(opened.txid),
        label: 'Review',
        variant: 'primary',
      },
      note: null,
    })
  })

  it('rounds the exact rate of the amounts up, never the floored rate the wasm gives', () => {
    const test: TermsPair = {
      ...pair,
      principal: { ...pair.principal, decimals: 3, symbol: 'TEST' },
    }
    const rate = (collateral: bigint, floored: bigint) => {
      const opened = item('pending', 90 * BLOCKS_PER_DAY, { principal: 1_000_000n, collateral })
      const figures = { ...FIGURES, principalPerCollateral: floored }
      return proposalRows([source(opened, { figures })], { ...context, pair: test })[0]
        .perCollateral
    }
    // 1,000 TEST against 0.16666666 tL-BTC is 6,000.00024; the wasm floors it to 6,000.
    expect(rate(16_666_666n, 6_000_000n)).toBe('6,000.01 TEST')
    // 1,000 TEST against 0.16666 tL-BTC is 6,000.2400096; the wasm floors it to 6,000.24.
    expect(rate(16_666_000n, 6_000_240n)).toBe('6,000.25 TEST')
  })

  it('says how long ago it arrived, "just now" in its own block, and its block while the tip is unknown', () => {
    const received = (listedAt: number, tipHeight = TIP) =>
      proposalRows([source(proposal(listedAt))], { ...context, tipHeight })[0].received
    expect(received(TIP)).toBe('just now')
    expect(received(TIP - 120)).toBe('2 h ago')
    expect(received(TIP - 3 * BLOCKS_PER_DAY)).toBe('3 days ago')
    expect(received(TIP - 10, 0)).toBe(`#${TIP - 10}`)
  })

  it("dashes the rate, the APR and the term until the creation's block is known", () => {
    const [row] = proposalRows(
      [source(proposal(), { figures: undefined, creationHeight: { kind: 'unconfirmed' } })],
      context,
    )
    expect(row).toMatchObject({
      principal: '5,000 USDt',
      perCollateral: '–',
      apr: '–',
      term: '–',
      badges: [{ tone: 'neutral', text: 'Not confirmed yet' }],
    })
    // still loading esplora's answer: the badge waits
    const [loading] = proposalRows(
      [source(proposal(), { figures: undefined, creationHeight: undefined })],
      context,
    )
    expect(loading.badges).toBe('loading')
    // the wasm gives no APR or rate
    const [none] = proposalRows(
      [source(proposal(), { figures: { ...FIGURES, aprBps: null, principalPerCollateral: null } })],
      context,
    )
    expect(none).toMatchObject({ perCollateral: '–', apr: '–', term: '90 days' })
  })

  it('says "Not checked" when the terms or the loan rules failed to load', () => {
    const [row] = proposalRows(
      [source(proposal(), { figures: undefined, creationHeight: undefined })],
      { ...context, checkFailed: true },
    )
    expect(row.badges).toEqual([{ tone: 'neutral', text: 'Not checked' }])
  })

  it('links "Broadcast again" to Review, offers Discard, or no action with its note', () => {
    const opened = proposal()
    const record = { txid: 'ab'.repeat(32) } as PrivateTxRecord
    const [again] = proposalRows(
      [
        source(opened, {
          state: {
            note: 'Your transaction was signed but not broadcast.',
            isProcessing: false,
            button: {
              kind: 'open',
              action: 'accept',
              item: opened,
              unsentTx: record,
              label: 'Broadcast again',
              variant: 'primary',
            },
          },
        }),
      ],
      context,
    )
    expect(again.action).toEqual({
      kind: 'link',
      to: lendReviewPath(opened.txid),
      label: 'Broadcast again',
      variant: 'primary',
    })
    expect(again.note).toBe('Your transaction was signed but not broadcast.')

    const [discard] = proposalRows(
      [
        source(opened, {
          state: {
            note: 'It can no longer be sent.',
            isProcessing: false,
            button: { kind: 'discard', record, label: 'Discard', variant: 'secondary' },
          },
        }),
      ],
      context,
    )
    expect(discard.action).toEqual({
      kind: 'discard',
      txid: record.txid,
      label: 'Discard',
      variant: 'secondary',
    })

    const [waiting] = proposalRows(
      [
        source(opened, {
          state: {
            note: 'Your transaction waits for its confirmation.',
            isProcessing: true,
            button: null,
          },
        }),
      ],
      context,
    )
    expect(waiting.action).toBeNull()
    expect(waiting.note).toBe('Your transaction waits for its confirmation.')
  })

  it('lists the newest first', () => {
    const older = proposal(TIP - 500)
    const newest = proposal(TIP - 5)
    const middle = proposal(TIP - 50)
    const rows = proposalRows(
      [older, newest, middle].map(opened => source(opened)),
      context,
    )
    expect(rows.map(row => row.id)).toEqual([newest.txid, middle.txid, older.txid])
  })
})

describe('ownTermsView', () => {
  const now = Date.UTC(2026, 11, 3, 12)
  const ownPair: PairTermsInput = {
    principal_asset: pair.principal.id,
    collateral_asset: pair.collateral.id,
    min_apr_bps: 600,
    max_principal_per_collateral: '6200000000000',
    min_term_days: 30,
    max_term_days: 180,
    min_principal: '100000000000',
    max_principal: '5000000000000',
  }
  const entry = (publishedAt: number | null) =>
    ({ terms_published_at: publishedAt }) as unknown as DirectoryEntry
  const verified = (pairs: PairTermsInput[], publishedAt: number | null = null): OwnEntry => ({
    entry: entry(publishedAt),
    check: { status: 'verified', terms: { pairs } },
  })

  it("shows the lender's terms for the pair, with when they were published", () => {
    expect(
      ownTermsView(verified([ownPair], (now - 3 * 3_600_000) / 1000), false, pair, now),
    ).toEqual({ kind: 'published', pair: ownPair, published: 'published 3 hours ago' })
    expect(ownTermsView(verified([ownPair]), false, pair, now)).toEqual({
      kind: 'published',
      pair: ownPair,
    })
  })

  it('says why there are no terms to show: none published, not verified, or for other assets', () => {
    expect(ownTermsView({ entry: null, check: null }, false, pair, now)).toEqual({
      kind: 'missing',
      reason: 'no-terms',
    })
    expect(
      ownTermsView({ entry: entry(null), check: { status: 'unsigned' } }, false, pair, now),
    ).toEqual({
      kind: 'missing',
      reason: 'unverified',
    })
    expect(
      ownTermsView({ entry: entry(null), check: { status: 'invalid' } }, false, pair, now),
    ).toEqual({
      kind: 'missing',
      reason: 'unverified',
    })
    const otherPair = { ...ownPair, principal_asset: 'e'.repeat(64) }
    expect(ownTermsView(verified([otherPair]), false, pair, now)).toEqual({
      kind: 'missing',
      reason: 'other-pair',
    })
  })

  it('waits for the entry, and says when it failed to load', () => {
    expect(ownTermsView(undefined, false, pair, now)).toEqual({ kind: 'loading' })
    expect(ownTermsView(undefined, true, pair, now)).toEqual({ kind: 'failed' })
  })
})
