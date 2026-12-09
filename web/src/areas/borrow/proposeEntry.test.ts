import { describe, expect, it } from 'vitest'

import { termsBadges } from '@/areas/lend/termsBadges'
import type { PairTermsInput, ProposalInput, TermsPair } from '@/privateLending/lenderTerms'
import { checkAgainstTerms } from '@/privateLending/proposalCheck'
import { wasm } from '@/test/wasm'

import { consoleBadgeWithoutTerms, proposeEntry, type ProposeEntryInput } from './proposeEntry'
import type { Lender } from './useLenders'

/** A valid key of the master blinding key `seed`: its x-only hex and its `lk1` text. */
function keyOf(seed: string): { pubkey: string; keyText: string } {
  const key = wasm.LendingKey.fromMasterBlindingKey(seed.repeat(32))
  return { pubkey: key.xOnlyPublicKey().toLowerCase(), keyText: key.keyText() }
}

/** The terms of `proposalForm.test.ts`: at least 6 %, 50,000 TEST per tL-BTC, 30 to 180 days. */
const PAIR: PairTermsInput = {
  principal_asset: 'a0'.repeat(32),
  collateral_asset: 'b0'.repeat(32),
  min_apr_bps: 600,
  max_principal_per_collateral: '5000000000000',
  min_term_days: 30,
  max_term_days: 180,
  min_principal: '100000000000',
  max_principal: '5000000000000',
}

const ACME: Lender = { ...keyOf('01'), name: 'Acme Capital', pair: PAIR, publishedAt: null }
const OTHER = keyOf('02')
const OWN = keyOf('03')

const base: Omit<ProposeEntryInput, 'param' | 'fromDirectory'> = {
  codec: wasm,
  pending: null,
  ownKey: OWN.pubkey,
  lenders: [ACME],
  entryOf: () => undefined,
  isHidden: () => false,
}

const BACK = '/borrow'
const NOT_LISTED =
  'That lender is no longer listed with verified terms. Choose a lender below, or paste the key your lender gave you.'

describe('proposeEntry', () => {
  it('waits for the wasm and the directory, and shows what failed', () => {
    for (const fromDirectory of [true, false]) {
      const at = { ...base, param: ACME.keyText, fromDirectory }
      expect(proposeEntry({ ...at, codec: undefined })).toEqual({ kind: 'loading' })
      expect(proposeEntry({ ...at, pending: { kind: 'loading' } })).toEqual({ kind: 'loading' })
    }
    const failed = {
      kind: 'directory-error' as const,
      error: new Error('The indexer did not answer.'),
      retry: () => undefined,
    }
    expect(
      proposeEntry({ ...base, param: ACME.keyText, fromDirectory: true, pending: failed }),
    ).toEqual({ kind: 'pending', pending: failed })
  })

  // Spec 6.3: a borrower who pastes a key needs no directory at all.
  it('opens path 2 for a pasted key when the directory failed, its listing unknown', () => {
    const failed = {
      kind: 'directory-error' as const,
      error: new Error('The indexer did not answer.'),
      retry: () => undefined,
    }
    const pasted = { ...base, param: OTHER.keyText, fromDirectory: false, pending: failed }
    expect(proposeEntry(pasted)).toEqual({
      kind: 'pasted',
      pubkey: OTHER.pubkey,
      keyText: OTHER.keyText,
      directoryUnavailable: true,
    })
    // Not even a listed lender's terms or name: the directory that failed told nothing.
    expect(
      proposeEntry({ ...pasted, param: ACME.keyText, entryOf: () => ({ name: 'Acme Capital' }) }),
    ).toEqual({
      kind: 'pasted',
      pubkey: ACME.pubkey,
      keyText: ACME.keyText,
      directoryUnavailable: true,
    })
    expect(proposeEntry({ ...pasted, param: OWN.keyText })).toMatchObject({ kind: 'redirect' })
    expect(proposeEntry({ ...pasted, ownKey: undefined })).toEqual({ kind: 'loading' })
  })

  // The wasm that failed to load is both the missing codec and the pending error: the error shows.
  it('shows the loan rules that failed to load, not an endless wait', () => {
    const failed = { kind: 'wasm-error' as const, error: new Error('No wasm.') }
    expect(
      proposeEntry({
        ...base,
        param: ACME.keyText,
        fromDirectory: false,
        codec: undefined,
        pending: failed,
      }),
    ).toEqual({ kind: 'pending', pending: failed })
  })

  it('redirects an old hex link to its lk1 path, keeping the directory marker', () => {
    expect(proposeEntry({ ...base, param: ACME.pubkey, fromDirectory: true })).toEqual({
      kind: 'redirect',
      to: `/borrow/${ACME.keyText}?from=directory`,
    })
    expect(
      proposeEntry({ ...base, param: ACME.pubkey.toUpperCase(), fromDirectory: false }),
    ).toEqual({ kind: 'redirect', to: `/borrow/${ACME.keyText}` })
  })

  it("sends a key that is not a key, or the wallet's own, back to the list with a note", () => {
    expect(proposeEntry({ ...base, param: 'nonsense', fromDirectory: false })).toEqual({
      kind: 'redirect',
      to: BACK,
      note: "That isn't a valid lending key. Choose a lender below.",
    })
    for (const fromDirectory of [true, false]) {
      expect(proposeEntry({ ...base, param: OWN.keyText, fromDirectory })).toEqual({
        kind: 'redirect',
        to: BACK,
        note: 'That key is your own: you cannot borrow from yourself. Choose a lender below.',
      })
    }
  })

  it('opens path 1 only for a marked key that is a listed lender', () => {
    expect(proposeEntry({ ...base, param: ACME.keyText, fromDirectory: true })).toEqual({
      kind: 'directory',
      lender: ACME,
    })
  })

  // Review focus 1: a marked URL whose key is not a listed lender never reaches path 2's send,
  // also when the key has a verified entry without terms for the pair.
  it('never lets the marker fall through to path 2', () => {
    for (const entryOf of [() => undefined, () => ({ name: 'Lookalike' })]) {
      expect(proposeEntry({ ...base, entryOf, param: OTHER.keyText, fromDirectory: true })).toEqual(
        { kind: 'redirect', to: BACK, note: NOT_LISTED },
      )
    }
    // A lender that left the directory since the card was opened.
    expect(
      proposeEntry({ ...base, lenders: [], param: ACME.keyText, fromDirectory: true }),
    ).toEqual({ kind: 'redirect', to: BACK, note: NOT_LISTED })
    // Nor when its entry no longer verifies.
    expect(
      proposeEntry({
        ...base,
        lenders: [],
        isHidden: pubkey => pubkey === ACME.pubkey,
        param: ACME.keyText,
        fromDirectory: true,
      }),
    ).toEqual({ kind: 'redirect', to: BACK, note: NOT_LISTED })
  })

  it('opens path 2 for an unmarked key, with the name and terms of its verified entry', () => {
    expect(proposeEntry({ ...base, param: ACME.keyText, fromDirectory: false })).toEqual({
      kind: 'pasted',
      pubkey: ACME.pubkey,
      keyText: ACME.keyText,
      name: 'Acme Capital',
      pair: PAIR,
    })
    expect(
      proposeEntry({
        ...base,
        param: OTHER.keyText,
        fromDirectory: false,
        entryOf: pubkey => (pubkey === OTHER.pubkey ? { name: 'Lookalike' } : undefined),
      }),
    ).toEqual({ kind: 'pasted', ...OTHER, name: 'Lookalike' })
    expect(proposeEntry({ ...base, param: OTHER.keyText, fromDirectory: false })).toEqual({
      kind: 'pasted',
      ...OTHER,
    })
  })

  // F5: a key whose directory entry does not verify is not "not in the directory": its name and
  // terms are not used, and the lender's console marks the proposal "Your terms do not verify".
  it('opens path 2 for a key whose directory entry does not verify, saying so', () => {
    expect(
      proposeEntry({
        ...base,
        param: OTHER.keyText,
        fromDirectory: false,
        isHidden: pubkey => pubkey === OTHER.pubkey,
      }),
    ).toEqual({ kind: 'pasted', ...OTHER, unverified: true })
  })

  // F1: a refetch while the creation dialog is open never redirects or unmounts it: the page keeps
  // the entry it opened the dialog with until the dialog closes.
  it('keeps the entry a creation dialog is open on, and redirects once it closes', () => {
    const opened = { kind: 'directory' as const, lender: ACME }
    const marked = { ...base, param: ACME.keyText, fromDirectory: true }
    // The lender left the directory: a successful refetch.
    expect(proposeEntry({ ...marked, lenders: [], opened })).toBe(opened)
    expect(proposeEntry({ ...marked, lenders: [], opened: null })).toEqual({
      kind: 'redirect',
      to: BACK,
      note: NOT_LISTED,
    })
    // Whatever else the route's entry turns to meanwhile.
    const failed = {
      kind: 'directory-error' as const,
      error: new Error('The indexer did not answer.'),
      retry: () => undefined,
    }
    expect(proposeEntry({ ...marked, pending: failed, opened })).toBe(opened)
    expect(proposeEntry({ ...marked, pending: { kind: 'loading' }, opened })).toBe(opened)
    const pasted = { kind: 'pasted' as const, ...OTHER }
    expect(
      proposeEntry({
        ...base,
        param: OTHER.keyText,
        fromDirectory: false,
        ownKey: OTHER.pubkey,
        opened: pasted,
      }),
    ).toBe(pasted)
  })
})

describe('consoleBadgeWithoutTerms', () => {
  // What the lender's console really marks such a proposal: its verdict, then its badge.
  const PAIR_INFO: TermsPair = {
    principal: { id: PAIR.principal_asset, decimals: 8, symbol: 'TEST' },
    collateral: { id: PAIR.collateral_asset, decimals: 8, symbol: 'tL-BTC' },
  }
  const proposal: ProposalInput = {
    principal_asset: PAIR.principal_asset,
    collateral_asset: PAIR.collateral_asset,
    principal_amount: '500000000000',
    collateral_amount: '8500000',
    repayment_amount: '508630136987',
    term_blocks: 90 * 1440,
  }
  const badge = (own: Parameters<typeof checkAgainstTerms>[1]) => {
    const badges = termsBadges(checkAgainstTerms(wasm, own, proposal, PAIR_INFO), false, undefined)
    return badges === 'loading' ? badges : badges.map(({ text }) => text)
  }

  it('names no badge while what the directory holds of the key is unknown', () => {
    expect(consoleBadgeWithoutTerms('unknown')).toBeNull()
  })

  it("names the badge the lender's console gives a key with no entry", () => {
    expect(badge(null)).toEqual([consoleBadgeWithoutTerms('unlisted')])
    expect(consoleBadgeWithoutTerms('unlisted')).toBe('No terms published')
  })

  it('names the badge it gives a listed key with no terms for the pair', () => {
    const otherPair = { ...PAIR, principal_asset: 'c0'.repeat(32) }
    expect(badge({ status: 'verified', terms: { pairs: [otherPair] } })).toEqual([
      consoleBadgeWithoutTerms('listed'),
    ])
    expect(consoleBadgeWithoutTerms('listed')).toBe('Pair you do not lend')
  })

  it('names the badge it gives a key whose entry does not verify', () => {
    for (const status of ['unsigned', 'invalid'] as const) {
      expect(badge({ status })).toEqual([consoleBadgeWithoutTerms('unverified')])
    }
    expect(consoleBadgeWithoutTerms('unverified')).toBe('Your terms do not verify')
  })
})
