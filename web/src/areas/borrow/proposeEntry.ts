// How Propose is reached (spec 5.4): which of its two paths the route opens, or where it sends the
// borrower instead. Path 1 is a directory card's link, marked `?from=directory`: the key check
// compares against the listed lender's key. Path 2 is any unmarked key, pasted or a lender's link:
// a valid key that is not the wallet's own is enough. This module is pure, so tests import it.
import { borrowLenderPath, RoutePath } from '@/constants/routes'
import { type KeyCodec, parseRouteKey } from '@/privateLending/keyText'
import type { PairTermsInput } from '@/privateLending/lenderTerms'

import type { Lender, LendersPending } from './useLenders'

export interface ProposeEntryInput {
  /** The route's `:lenderKey`. */
  param: string
  /** `isFromDirectory(searchParams)`: the route carries path 1's marker. */
  fromDirectory: boolean
  /** The wasm's key codec; undefined while the wasm loads. */
  codec: KeyCodec | undefined
  /** `useLenders().pending`. */
  pending: LendersPending | null
  ownKey: string | undefined
  /** The verified entries with terms for the pair, the wallet's own left out. */
  lenders: Lender[]
  /** The name of any verified directory entry of an x-only key, terms for the pair or not. */
  entryOf: (pubkey: string) => { name: string } | undefined
  /** Whether the directory lists an entry of an x-only key that does not verify. */
  isHidden: (pubkey: string) => boolean
  /**
   * The entry the creation dialog was opened on, while it is open; null or absent otherwise. It
   * wins over everything else, so that no refetch redirects or unmounts a running creation.
   */
  opened?: OpenedEntry | null
}

export type ProposeEntry =
  | { kind: 'loading' }
  /** What failed: the directory, the wallet's key or the loan rules. */
  | { kind: 'pending'; pending: Exclude<LendersPending, { kind: 'loading' }> }
  /** Back to Choose a lender with `note`, or an old link to its `lk1` form. */
  | { kind: 'redirect'; to: string; note?: string }
  /** Path 1: a listed lender, opened from its card. */
  | { kind: 'directory'; lender: Lender }
  /**
   * Path 2: the route's key, with the name of its verified entry if it has one, and its terms for
   * the pair if it published them; or `unverified` when its directory entry does not verify, so
   * neither is used.
   */
  | {
      kind: 'pasted'
      pubkey: string
      keyText: string
      name?: string
      pair?: PairTermsInput
      unverified?: true
    }

/** An entry that opens the form: path 1 or path 2. */
export type OpenedEntry = Extract<ProposeEntry, { kind: 'directory' | 'pasted' }>

const back = (note: string): ProposeEntry => ({ kind: 'redirect', to: RoutePath.Borrow, note })

/**
 * What the directory holds of a key proposed to without terms: no entry (`unlisted`), a verified
 * entry with no terms for the pair (`listed`), or an entry that does not verify (`unverified`).
 */
export type KeyListing = 'unlisted' | 'listed' | 'unverified'

/**
 * The badge the lender's console gives a proposal sent on path 2 without terms
 * (`checkAgainstTerms`, then `termsBadges`): "No terms published" for a key with no directory
 * entry, "Pair you do not lend" for one whose verified entry has no terms for the pair, and "Your
 * terms do not verify" for one whose entry does not verify.
 */
export function consoleBadgeWithoutTerms(listing: KeyListing): string {
  switch (listing) {
    case 'unlisted':
      return 'No terms published'
    case 'listed':
      return 'Pair you do not lend'
    case 'unverified':
      return 'Your terms do not verify'
  }
}

/**
 * Where the route leads, in this order: the entry an open creation dialog was opened on, kept
 * until it closes; the wasm and the route's key (an old link's 64 hex characters redirect to the
 * `lk1` form, keeping the marker); what is still loading or failed (a directory that failed blocks
 * both paths, as path 2 could not say which terms apply); the wallet's own key; the marker, which
 * opens path 1 for a listed lender and otherwise goes back to the list, never to path 2; then path
 * 2. Once the dialog closes, a lender that left the directory meanwhile redirects.
 */
export function proposeEntry({
  param,
  fromDirectory,
  codec,
  pending,
  ownKey,
  lenders,
  entryOf,
  isHidden,
  opened,
}: ProposeEntryInput): ProposeEntry {
  if (opened) return opened
  if (codec === undefined) {
    // A wasm that failed to load is the codec missing too: say so rather than wait forever.
    return pending !== null && pending.kind !== 'loading'
      ? { kind: 'pending', pending }
      : { kind: 'loading' }
  }
  const route = parseRouteKey(param, codec)
  if (route.kind === 'legacy-hex') {
    return { kind: 'redirect', to: borrowLenderPath(route.keyText, { fromDirectory }) }
  }
  if (route.kind === 'invalid') {
    return back("That isn't a valid lending key. Choose a lender below.")
  }

  if (pending !== null) {
    return pending.kind === 'loading' ? { kind: 'loading' } : { kind: 'pending', pending }
  }

  const { pubkey, keyText } = route
  if (ownKey !== undefined && pubkey === ownKey.toLowerCase()) {
    return back('That key is your own: you cannot borrow from yourself. Choose a lender below.')
  }

  const listed = lenders.find(lender => lender.pubkey === pubkey)
  if (fromDirectory) {
    return listed === undefined
      ? back(
          'That lender is no longer listed with verified terms. Choose a lender below, or paste ' +
            'the key your lender gave you.',
        )
      : { kind: 'directory', lender: listed }
  }

  const name = listed?.name ?? entryOf(pubkey)?.name
  return {
    kind: 'pasted',
    pubkey,
    keyText,
    ...(name === undefined ? {} : { name }),
    ...(listed === undefined ? {} : { pair: listed.pair }),
    ...(name === undefined && isHidden(pubkey) ? { unverified: true } : {}),
  }
}
