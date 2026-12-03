// The words and figures of Review: its title, the line that says when the proposal arrived, the
// six figures of the loan, and how the lender signs. Pure, so tests import it.
import type { PrivateOfferTerms } from '@/privateLending/hooks/usePrivateOffers'
import { BLOCKS_PER_DAY, formatAprBps } from '@/privateLending/lenderTerms'
import type { WalletSignerType } from '@/providers/wallet/types'
import { GROUP_LOCALE } from '@/utils/decimalText'
import { formatBlockSpan } from '@/utils/format'

import type { AmountFormat } from '../amountFormat'
import type { ProposalFigures } from '../proposalFigures'
import type { CreationHeight } from '../useCreationHeights'
import type { FigureView } from '../viewTypes'

/** A figure of the loan with its note, such as how much of the repayment is interest. */
export interface ReviewFact extends FigureView {
  note?: string
}

/** Liquid finds a block about every minute. */
const MS_PER_BLOCK = 60_000
const MISSING = '–'

function dayCount(days: number): string {
  return `${days.toLocaleString(GROUP_LOCALE)} ${days === 1 ? 'day' : 'days'}`
}

/** `"Lend 5,000 USDt for 90 days"`, or without the term while it is not known. */
export function reviewTitle(
  principal: bigint,
  termBlocks: number | undefined,
  fmt: AmountFormat,
): string {
  const lend = `Lend ${fmt.principal(principal)}`
  return termBlocks === undefined ? lend : `${lend} for ${dayCount(termBlocks / BLOCKS_PER_DAY)}`
}

/**
 * The date block `height` is about to be found, counted from the tip at a block a minute:
 * `"about 2 March 2027"`. Undefined while the tip is unknown (0).
 */
export function aboutDate(height: number, tipHeight: number, now: number): string | undefined {
  if (!(tipHeight > 0)) return undefined
  const date = new Date(now + (height - tipHeight) * MS_PER_BLOCK)
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return `about ${day}`
}

/**
 * The six figures of the loan, in the canvas's order. The APR and the term count from the block
 * the creation confirmed in (`proposalFigures`): a dash until it is known, or when the wasm gives
 * no APR.
 */
export function reviewFacts(
  terms: Pick<
    PrivateOfferTerms,
    'principalAmount' | 'collateralAmount' | 'repaymentAmount' | 'loanExpirationTime'
  >,
  figures: Pick<ProposalFigures, 'termBlocks' | 'aprBps'> | undefined,
  tipHeight: number,
  now: number,
  fmt: AmountFormat,
): ReviewFact[] {
  const interest = terms.repaymentAmount - terms.principalAmount
  const aprBps = figures?.aprBps ?? null
  const expiryDate = aboutDate(terms.loanExpirationTime, tipHeight, now)
  return [
    { label: 'Principal', value: fmt.principal(terms.principalAmount), note: 'you lend' },
    {
      label: 'Collateral',
      value: fmt.collateral(terms.collateralAmount),
      note: 'locked in the loan now',
    },
    {
      label: 'Repayment',
      value: fmt.principal(terms.repaymentAmount),
      // A repayment below the principal is refused before anything opens; never negative here.
      ...(interest >= 0n ? { note: `${fmt.principal(interest)} of interest` } : {}),
    },
    {
      label: 'APR',
      value: aprBps === null ? MISSING : formatAprBps(Number(aprBps)),
      note: 'from the amounts and the term',
    },
    figures === undefined
      ? { label: 'Term', value: MISSING, note: 'counted from the block the proposal confirmed in' }
      : {
          label: 'Term',
          value: dayCount(figures.termBlocks / BLOCKS_PER_DAY),
          note: `${figures.termBlocks.toLocaleString(GROUP_LOCALE)} blocks`,
        },
    {
      label: 'Expiry',
      value: `block ${terms.loanExpirationTime.toLocaleString(GROUP_LOCALE)}`,
      ...(expiryDate === undefined ? {} : { note: expiryDate }),
    },
  ]
}

/** The creation's block as esplora reports it, in words. */
function creationText(creation: CreationHeight | undefined): string {
  switch (creation?.kind) {
    case 'confirmed':
      return `created at block ${creation.height.toLocaleString(GROUP_LOCALE)}`
    case 'failed':
      return "the creation's block could not be read"
    default:
      return 'creation not confirmed yet'
  }
}

/**
 * `"Received 10 min ago, created at block 2,714,202"`. How long ago counts from the block the
 * indexer lists the proposal at (`listedHeight`, for display only); the creation's block is
 * esplora's, which the term counts from. Without the tip, only the creation's block.
 */
export function receivedLine(
  tipHeight: number,
  listedHeight: number,
  creation: CreationHeight | undefined,
): string {
  const created = creationText(creation)
  if (!(tipHeight > 0)) return created.charAt(0).toUpperCase() + created.slice(1)
  const age = tipHeight - listedHeight
  const received = age < 1 ? 'Received just now' : `Received ${formatBlockSpan(age)} ago`
  return `${received}, ${created}`
}

/**
 * How the lender will sign the acceptance, by its signer. Jade and the seed are the signers that
 * run private loans; any other gets the general words.
 */
export function signerNote(signerType: WalletSignerType | null): string {
  switch (signerType) {
    case 'jade':
      return "You'll see the transaction and sign it on your Jade."
    case 'seed':
      return 'The app signs it with the seed phrase you connected.'
    default:
      return "You'll see the transaction and sign it in your wallet."
  }
}
