// Proposals as the canvas draws it (`Lend-Proposals`): the title with the scan's reach, the book's
// figures, then one box holding the lender's terms above the table of proposals, and the notes
// under it. The view takes its data as props and reads no provider, so the dev fixtures
// (`/dev/lend/proposals`) render it as the page does.
import { Skeleton } from '@heroui/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import LendingKey from '@/components/LendingKey'
import Notice from '@/components/Notice'
import { ScanNote, type ScanProgress } from '@/components/ScanNote'
import StatusPill from '@/components/StatusPill'
import TermsBar from '@/components/TermsBar'
import { UiButton } from '@/components/ui/UiButton'
import UnitText from '@/components/UnitText'
import { RoutePath } from '@/constants/routes'
import type { TermsPair } from '@/privateLending/lenderTerms'
import { ErrorHandler } from '@/utils/errorHandler'

import type { ActionView, FigureView, PillView } from '../viewTypes'
import BookFigures, { BookFiguresSkeleton } from './BookFigures'
import LedgerTable, {
  type LedgerColumn,
  LedgerRow,
  type LedgerScan,
  RowAction,
} from './LedgerTable'
import type { OwnTermsView, ProposalAction, ProposalRowView } from './proposalRows'

const PROFILE_LINK = 'font-semibold underline underline-offset-4'

/** Why the lender's terms are not shown, and what the badges say instead. */
function missingTermsText(
  reason: Extract<OwnTermsView, { kind: 'missing' }>['reason'],
  pair: TermsPair,
): { why: string; publish: string } {
  switch (reason) {
    case 'no-terms':
      return {
        why: 'You have no published terms, so proposals show as "No terms published".',
        publish: 'Publish them in',
      }
    case 'unverified':
      return {
        why: 'Your published terms do not verify, so proposals show as "Your terms do not verify".',
        publish: 'Publish them again in',
      }
    case 'other-pair':
      return {
        why: `Your published terms are not for ${pair.principal.symbol} against ${pair.collateral.symbol}, so proposals show as "Pair you do not lend".`,
        publish: 'Publish them in',
      }
  }
}

interface YourTermsProps {
  /** `ownTermsView`. */
  terms: OwnTermsView
  pair: TermsPair
  /** Why the lender's entry failed to load, and a retry, for `failed`. */
  error?: unknown
  onRetry?: () => void
}

/**
 * The top of the table's box: the lender's published terms (Public) with when they were published;
 * or, without verified terms, a notice linking to Profile and terms; or the alert of an entry that
 * failed to load, with Try again.
 */
export function YourTerms({ terms, pair, error, onRetry }: YourTermsProps) {
  switch (terms.kind) {
    case 'loading':
      return (
        <div className='bg-surface-quiet px-6 py-4' aria-hidden='true'>
          <Skeleton className='h-6 w-full max-w-xl rounded' />
        </div>
      )
    case 'failed':
      return (
        <div className='px-4 pt-4 pb-1 sm:px-6 sm:pt-5'>
          <Notice role='alert' className='flex flex-wrap items-center justify-between gap-2'>
            <span>
              Your terms could not be loaded, so proposals cannot be checked against them:{' '}
              {ErrorHandler.describe(error)}
            </span>
            {onRetry && (
              <UiButton size='sm' variant='ghost' onPress={onRetry}>
                Try again
              </UiButton>
            )}
          </Notice>
        </div>
      )
    case 'missing': {
      const { why, publish } = missingTermsText(terms.reason, pair)
      return (
        <div className='px-4 pt-4 pb-1 sm:px-6 sm:pt-5'>
          <Notice>
            <p>
              <UnitText>{why}</UnitText> {publish}{' '}
              <Link to={RoutePath.LendProfile} className={PROFILE_LINK}>
                Profile and terms
              </Link>
              .
            </p>
          </Notice>
        </div>
      )
    }
    case 'published':
      return (
        <TermsBar
          title='Your terms'
          pair={terms.pair}
          principal={pair.principal}
          collateral={pair.collateral}
          note={terms.published}
        />
      )
  }
}

/**
 * A proposal against the lender's terms: its badges, or a placeholder while it is checked. Each
 * badge follows the text's alignment: at the start in the table, at the end in a card.
 */
function Badges({ badges }: { badges: PillView[] | 'loading' }) {
  if (badges === 'loading') {
    return (
      <>
        <Skeleton className='h-6 w-24 rounded-full' />
        <span className='sr-only'>Checking…</span>
      </>
    )
  }
  return (
    <ul className='flex flex-col gap-1.5'>
      {badges.map(({ tone, text }) => (
        <li key={text}>
          <StatusPill tone={tone}>{text}</StatusPill>
        </li>
      ))}
    </ul>
  )
}

/** A row's action as the ledger draws it: Discard as a button that runs `onDiscard`. */
function actionView(
  action: ProposalAction | null,
  onDiscard: (txid: string) => void,
): ActionView | null {
  if (action?.kind !== 'discard') return action
  const { txid, label, variant } = action
  return { kind: 'button', label, variant, onPress: () => onDiscard(txid) }
}

function ProposalRow({
  row,
  onDiscard,
}: {
  row: ProposalRowView
  onDiscard: (txid: string) => void
}) {
  return (
    <LedgerRow
      cells={[
        {
          content: (
            <div className='flex flex-col items-start gap-0.5'>
              <LendingKey keyText={row.borrower.keyText} name={row.borrower.name} />
              <span className='text-muted text-note whitespace-nowrap' title={row.receivedTitle}>
                {row.received}
              </span>
            </div>
          ),
        },
        {
          content: (
            <span className='font-semibold'>
              <UnitText>{row.principal}</UnitText>
            </span>
          ),
        },
        { content: row.collateral },
        { content: row.perCollateral },
        { content: row.apr },
        { content: row.term, title: row.termTitle },
        { content: <Badges badges={row.badges} /> },
        { content: <RowAction action={actionView(row.action, onDiscard)} note={row.note} /> },
      ]}
    />
  )
}

export interface ProposalsViewProps {
  /** `proposalsHeading`, or "Proposals" until the scan answers: never a count it has not made. */
  heading: string
  /** The offers' scan: its reach, and the table's loading and failed states. */
  scan: LedgerScan & ScanProgress
  /** `bookFigures(…, 'proposals', …)`; undefined until the scan answers. */
  figures: FigureView[] | undefined
  /** The top of the table's box: `YourTerms`. */
  terms: ReactNode
  /** The collateral's symbol, for the column of the principal per collateral coin. */
  collateralSymbol: string
  /** `proposalRows`. */
  rows: ProposalRowView[]
  /** Drops a saved acceptance that can no longer be sent: a row's Discard. */
  onDiscard: (txid: string) => void
  /** Offers addressed to the lender's key that the table leaves out. */
  unopened: number
}

/** The lender's proposals, with its book's figures and its own terms. */
export default function ProposalsView({
  heading,
  scan,
  figures,
  terms,
  collateralSymbol,
  rows,
  onDiscard,
  unopened,
}: ProposalsViewProps) {
  const columns: LedgerColumn[] = [
    { label: 'Borrower', kind: 'party' },
    { label: 'Principal', align: 'right' },
    { label: 'Collateral', align: 'right' },
    { label: `Per ${collateralSymbol}`, align: 'right' },
    { label: 'APR', align: 'right' },
    { label: 'Term', align: 'right' },
    { label: 'Your terms', className: 'min-w-48' },
    { label: 'Action', kind: 'action' },
  ]

  return (
    <div className='flex flex-col gap-7'>
      <header className='flex flex-wrap items-end justify-between gap-x-6 gap-y-2'>
        <h1 className='text-title-phone sm:text-title font-display font-bold'>{heading}</h1>
        <ScanNote offers={scan} />
      </header>

      {figures !== undefined ? (
        <BookFigures figures={figures} />
      ) : (
        // A failed scan shows no figures: never zero loans (spec 6.5).
        !scan.isError && <BookFiguresSkeleton count={4} />
      )}

      <div className='flex flex-col gap-4'>
        <LedgerTable
          offers={scan}
          caption='Proposals addressed to you'
          columns={columns}
          header={terms}
          isEmpty={rows.length === 0}
          loadingText='Scanning for proposals addressed to you…'
          emptyText={
            <>
              <p>No proposals yet. Share your key or the link to propose to you.</p>
              <Link
                to={RoutePath.LendProfile}
                className='text-private-text inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline'
              >
                Profile and terms
              </Link>
            </>
          }
        >
          {rows.map(row => (
            <ProposalRow key={row.id} row={row} onDiscard={onDiscard} />
          ))}
        </LedgerTable>

        <div className='text-muted flex flex-col gap-1 text-sm'>
          <p>
            Only you and each borrower can read a proposal. Accepting asks you to check the terms
            and sign; nothing is accepted automatically.
          </p>
          {unopened > 0 && (
            <p>
              Not shown: {unopened} {unopened === 1 ? 'offer' : 'offers'} addressed to your key that
              failed verification, whose terms could not be opened, that use other assets, or that
              the indexer no longer lists.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
