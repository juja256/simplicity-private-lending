// What Proposals shows, from what its container reads: the title, the rows of the table (each
// pending proposal with its figures, badges and action) and the lender's own terms above them.
// Pure, so tests import it: it takes only types from the hooks and the offer view.
import type { ReactNode } from 'react'

import { lendReviewPath } from '@/constants/routes'
import type { OwnEntry } from '@/privateLending/hooks/useDirectory'
import {
  BLOCKS_PER_DAY,
  findPairTerms,
  formatAprBps,
  type PairTermsInput,
  type TermsPair,
} from '@/privateLending/lenderTerms'
import type { LenderAction, OfferActionState, OpenedOfferItem } from '@/privateLending/offerView'
import { formatPrincipalPerCollateral, GROUP_LOCALE } from '@/utils/decimalText'
import { formatBlockSpan, formatDays, formatHeight, MISSING_FIGURE } from '@/utils/format'
import { formatTimeAgo } from '@/utils/timeAgo'

import type { AmountFormat } from '../amountFormat'
import type { ActionVariant, ActionView, PillView } from '../viewTypes'
import type { ProposalFigures } from './proposalFigures'
import { termsBadges } from './termsBadges'
import type { CreationHeight } from './useCreationHeights'

/** "3 proposals wait for you", counted as the Proposals tab counts them (`bookSummary`). */
export function proposalsHeading(waiting: number): string {
  if (waiting === 0) return 'No proposals wait for you'
  if (waiting === 1) return '1 proposal waits for you'
  return `${waiting.toLocaleString(GROUP_LOCALE)} proposals wait for you`
}

/** A pending proposal as the container reads it. */
export interface ProposalSource {
  item: OpenedOfferItem
  /** `proposalFigures`: undefined until the wasm and the creation's block (esplora's) are known. */
  figures: ProposalFigures | undefined
  /** What esplora answered about the creation, for the badge while there are no figures. */
  creationHeight: CreationHeight | undefined
  /** The borrower key's verified directory name, if it has one. */
  borrowerName: string | undefined
  /** `offerActionState` of the proposal. */
  state: OfferActionState<LenderAction>
}

export interface ProposalRowContext {
  /** The chain tip, or 0 while unknown. */
  tipHeight: number
  /** The check cannot run: the lender's terms, or the app's loan rules, could not be loaded. */
  checkFailed: boolean
  pair: TermsPair
  fmt: AmountFormat
}

/**
 * A row's action: Review, or "Broadcast again" for a saved acceptance, as a link to the proposal's
 * own page; or Discard, which drops a saved acceptance that can no longer be sent.
 */
export type ProposalAction =
  | Extract<ActionView, { kind: 'link' }>
  | { kind: 'discard'; txid: string; label: string; variant: ActionVariant }

/** A row of the Proposals table, as text. */
export interface ProposalRowView {
  /** The proposal's creation txid. */
  id: string
  borrower: { keyText: string; name?: string }
  /** When the indexer listed it: "10 min ago", or its block while the tip is unknown. */
  received: string
  receivedTitle?: string
  principal: string
  collateral: string
  /** The principal per whole collateral coin, as `formatPrincipalPerCollateral` writes it. */
  perCollateral: string
  apr: string
  term: string
  termTitle?: string
  /** `termsBadges`. */
  badges: PillView[] | 'loading'
  action: ProposalAction | null
  /** Why there is no action, or what it waits for. */
  note: ReactNode
}

/** Why a creation has no block yet, for its badge: undefined while esplora's answer loads. */
function pendingOf(height: CreationHeight | undefined): 'unconfirmed' | 'failed' | undefined {
  return height === undefined || height.kind === 'confirmed' ? undefined : height.kind
}

/** How long ago the indexer listed a proposal, for display only: never what a term counts from. */
function receivedText(listedAt: number, tipHeight: number): string {
  if (!(tipHeight > 0)) return `block ${formatHeight(listedAt)}`
  const age = tipHeight - listedAt
  return age < 1 ? 'just now' : `${formatBlockSpan(age)} ago`
}

function proposalAction({ button }: OfferActionState<LenderAction>): ProposalAction | null {
  if (button === null) return null
  if (button.kind === 'discard') {
    return {
      kind: 'discard',
      txid: button.record.txid,
      label: button.label,
      variant: button.variant,
    }
  }
  return {
    kind: 'link',
    to: lendReviewPath(button.item.txid),
    label: button.label,
    variant: button.variant,
  }
}

/**
 * The table's rows, newest first. The rate, the APR and the term are a dash until the creation's
 * block is known, as `proposalFigures` counts them from it. The rate is written from the amounts,
 * exactly and rounded up, not from the wasm's, which is floored to base units: that one only says
 * whether there is a rate.
 */
export function proposalRows(
  proposals: ProposalSource[],
  { tipHeight, checkFailed, pair, fmt }: ProposalRowContext,
): ProposalRowView[] {
  return [...proposals]
    .sort((a, b) => b.item.candidate.created_at_height - a.item.candidate.created_at_height)
    .map(({ item, figures, creationHeight, borrowerName, state }) => {
      const { terms, candidate } = item
      // The indexer's height, for display only: the term and the check take esplora's.
      const listedAt = candidate.created_at_height
      const hasRate = (figures?.principalPerCollateral ?? null) !== null
      const aprBps = figures?.aprBps ?? null
      return {
        id: item.txid,
        borrower: {
          keyText: terms.borrowerKeyText,
          ...(borrowerName === undefined ? {} : { name: borrowerName }),
        },
        received: receivedText(listedAt, tipHeight),
        receivedTitle: `Block ${formatHeight(listedAt)}, as the indexer reports it`,
        principal: fmt.principal(terms.principalAmount),
        collateral: fmt.collateral(terms.collateralAmount),
        perCollateral: hasRate
          ? `${formatPrincipalPerCollateral(
              terms.principalAmount,
              terms.collateralAmount,
              pair.principal.decimals,
              pair.collateral.decimals,
            )} ${pair.principal.symbol}`
          : MISSING_FIGURE,
        apr: aprBps === null ? MISSING_FIGURE : formatAprBps(Number(aprBps)),
        term:
          figures === undefined ? MISSING_FIGURE : formatDays(figures.termBlocks / BLOCKS_PER_DAY),
        termTitle: `Expires at block ${formatHeight(terms.loanExpirationTime)}`,
        badges: termsBadges(figures?.verdict, checkFailed, pendingOf(creationHeight)),
        action: proposalAction(state),
        note: state.note,
      }
    })
}

/** The lender's own terms, as the box above the table shows them. */
export type OwnTermsView =
  | { kind: 'loading' }
  | { kind: 'failed' }
  /**
   * No terms to show: none published (`no-terms`), an entry that does not verify, or verified
   * terms without the configured pair, as the badges then say.
   */
  | { kind: 'missing'; reason: 'no-terms' | 'unverified' | 'other-pair' }
  /** The verified terms for the configured pair, with "published 3 hours ago" when known. */
  | { kind: 'published'; pair: PairTermsInput; published?: string }

/**
 * The lender's own terms from its entry (`useDirectory`'s `own`): undefined while it loads, or
 * `failed` to load. Only the terms its key signed are shown; when they were published is the
 * indexer's word (`terms_published_at`, not signed), counted from `now`.
 */
export function ownTermsView(
  own: OwnEntry | undefined,
  failed: boolean,
  pair: TermsPair,
  now: number,
): OwnTermsView {
  if (own === undefined) return failed ? { kind: 'failed' } : { kind: 'loading' }
  const { entry, check } = own
  if (check === null) return { kind: 'missing', reason: 'no-terms' }
  if (check.status !== 'verified') return { kind: 'missing', reason: 'unverified' }
  const ownPair = findPairTerms(check.terms, pair)
  if (ownPair === undefined) return { kind: 'missing', reason: 'other-pair' }
  const publishedAt = entry?.terms_published_at ?? null
  return publishedAt === null
    ? { kind: 'published', pair: ownPair }
    : {
        kind: 'published',
        pair: ownPair,
        published: `published ${formatTimeAgo(publishedAt * 1000, now)}`,
      }
}
