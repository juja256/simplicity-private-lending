// My loans as the canvas draws it (`Borrow-Loans`, `Borrow-D-Loans`): the title, with who can read
// the loans beside it from 1024 px and under the list on a phone; the totals in a row from 1024 px;
// then the loans as cards, the new proposals first, one column on a phone and two from 1024 px. The
// view takes its data as props and reads no provider, so the dev fixtures (`/dev/borrow/loans`)
// render it as the page does.
import { buttonVariants, Skeleton, Spinner } from '@heroui/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import Figure from '@/components/Figure'
import ArrowSquareOutIcon from '@/components/icons/ArrowSquareOutIcon'
import LendingKey from '@/components/LendingKey'
import Notice from '@/components/Notice'
import { OffersLoadError } from '@/components/OffersLoadError'
import PrivacyTag from '@/components/PrivacyTag'
import { ScanNote, type ScanProgress } from '@/components/ScanNote'
import StatusPill from '@/components/StatusPill'
import { UiButton } from '@/components/ui/UiButton'
import UnitText from '@/components/UnitText'
import { RoutePath } from '@/constants/routes'
import { ErrorHandler } from '@/utils/errorHandler'

import type { ActionView, PillView } from '../viewTypes'
import BorrowerTitle from './BorrowerTitle'
import { type CardLine, cardLineText, type CardTitle, type LoanCardView } from './loanCard'

const CARD = 'bg-surface flex min-w-0 flex-col gap-3 rounded-3xl p-5 sm:p-6'
/** One column on a phone, two from 1024 px. */
const GRID = 'grid grid-cols-1 items-start gap-5 lg:grid-cols-2'
const PRIVACY = 'Only you and each lender can read these loans.'

/** A card's title, the name in `<bdi>`, as `CardTitle` says. */
function TitleText({ title }: { title: CardTitle }) {
  switch (title.kind) {
    case 'waiting':
      return title.name === undefined ? (
        'Waiting for the lender'
      ) : (
        <>
          Waiting for <bdi>{title.name}</bdi>
        </>
      )
    case 'accepted':
      return title.name === undefined ? (
        'The lender accepted'
      ) : (
        <>
          <bdi>{title.name}</bdi> accepted
        </>
      )
    case 'named':
      return title.name === undefined ? 'Your loan' : <bdi>{title.name}</bdi>
    case 'unopened':
      return 'Your proposal'
  }
}

/** A card's line, a name in it in `<bdi>`, as `CardLine` says. */
function LineText({ line }: { line: CardLine }) {
  if (typeof line === 'string') return <UnitText>{line}</UnitText>
  return (
    <>
      {line.before}
      <bdi className='wrap-anywhere'>{line.name}</bdi>
      {line.after}
    </>
  )
}

/** The card's title and its pill, on one line while they fit. */
function CardHead({ title, pill }: { title: ReactNode; pill: PillView | undefined }) {
  return (
    <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5'>
      <h2 className='font-display min-w-0 text-lg font-bold wrap-break-word'>{title}</h2>
      {pill && <StatusPill tone={pill.tone}>{pill.text}</StatusPill>}
    </div>
  )
}

/** A card's action: a link to a page (Repay), or a button (a dialog's action, or Discard). */
function ActionControl({ action }: { action: ActionView }) {
  const className = 'max-w-full max-sm:w-full'
  const label = <span className='min-w-0 truncate'>{action.label}</span>
  return action.kind === 'link' ? (
    <Link to={action.to} className={buttonVariants({ variant: action.variant, className })}>
      {label}
    </Link>
  ) : (
    <UiButton variant={action.variant} className={className} onPress={action.onPress}>
      {label}
    </UiButton>
  )
}

/** The note beside an action, with a spinner while this browser's transaction confirms. */
function ActionNote({ isProcessing, children }: { isProcessing: boolean; children: ReactNode }) {
  return (
    <p className='text-muted min-w-0 flex-1 basis-48 text-sm'>
      {isProcessing && (
        <Spinner
          size='sm'
          color='current'
          className='mr-2 inline-block size-3 align-[-1px]'
          aria-hidden
        />
      )}
      {children}
    </p>
  )
}

/** What an active loan still owes, a bar of what it repaid of the whole, and that in words. */
function Owed({ owed }: { owed: NonNullable<LoanCardView['owed']> }) {
  const percent = Math.min(100, Math.max(0, owed.ratio * 100))
  return (
    <div className='flex flex-col gap-1.5'>
      <p className='font-display text-section font-semibold tabular-nums'>
        <UnitText>{owed.owed}</UnitText>
      </p>
      <div
        role='progressbar'
        aria-label={owed.repaid}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className='bg-background h-2 overflow-hidden rounded-full'
      >
        <div className='bg-private h-full rounded-full' style={{ width: `${percent}%` }} />
      </div>
      <p className='text-muted text-note tabular-nums'>
        <UnitText>{owed.repaid}</UnitText>
      </p>
    </div>
  )
}

export interface LoanCardProps {
  card: LoanCardView
  action: ActionView | null
  /** What the loan's action waits for, or why it has none. */
  note: ReactNode
  /** A transaction of this browser for the loan waits for its confirmation. */
  isProcessing: boolean
  /** The loan's messages (`MessagesLink`), beside its action; it shows nothing without any. */
  messages?: ReactNode
}

/**
 * One loan: its title and pill, the lender's short key under them, its loan line, what its status
 * says, for an active loan what it still owes, what it repaid and its collateral, then its action,
 * its messages and the note. The key has no copy button, as on the directory's cards.
 */
export function LoanCard({ card, action, note, isProcessing, messages }: LoanCardProps) {
  const { title, lenderKey, pill, loanLine, lines, owed, collateral } = card
  return (
    <li className={CARD}>
      <div className='flex flex-col gap-1'>
        <CardHead title={<TitleText title={title} />} pill={pill} />
        {lenderKey && (
          <p className='text-muted text-xs'>
            <LendingKey keyText={lenderKey} copy='none' />
          </p>
        )}
      </div>
      {loanLine && (
        <p className='text-muted tabular-nums'>
          <UnitText>{loanLine}</UnitText>
        </p>
      )}
      {lines.map(line => (
        <p key={cardLineText(line)} className='text-ink-body'>
          <LineText line={line} />
        </p>
      ))}
      {owed && <Owed owed={owed} />}
      {collateral && (
        <div className='grid gap-x-6 gap-y-3 tabular-nums sm:grid-cols-2'>
          {collateral.map(figure => (
            <Figure key={figure.label} label={figure.label} value={figure.value} />
          ))}
        </div>
      )}
      {/* Hidden while empty; the messages' own button is sized to a 44 px target from here. */}
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 empty:hidden [&>button]:min-h-11'>
        {action && <ActionControl action={action} />}
        {messages}
        {note && <ActionNote isProcessing={isProcessing}>{note}</ActionNote>}
      </div>
    </li>
  )
}

export interface NewProposalCardProps {
  pill: PillView
  note: string
  isProcessing: boolean
  /** "Broadcast again" or "Discard", while one applies. */
  action: ActionView | null
  /** The creation on the explorer. */
  txUrl: string
}

/** A proposal this browser made that the scan has not listed yet: Not sent, Sending or Sent. */
export function NewProposalCard({ pill, note, isProcessing, action, txUrl }: NewProposalCardProps) {
  return (
    <li className={CARD}>
      <CardHead title='Your new proposal' pill={pill} />
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
        {action && <ActionControl action={action} />}
        <ActionNote isProcessing={isProcessing}>
          {note}{' '}
          <a
            className='text-private-ink inline-flex items-center gap-1 hover:underline'
            href={txUrl}
            target='_blank'
            rel='noopener noreferrer'
          >
            View transaction
            <ArrowSquareOutIcon className='size-3.5' aria-hidden />
          </a>
        </ActionNote>
      </div>
    </li>
  )
}

/** Two cards' outlines while the scan loads. */
function CardsSkeleton() {
  return (
    <>
      <p role='status' className='sr-only'>
        Looking for your loans…
      </p>
      <div className={GRID} aria-hidden='true'>
        {[0, 1].map(index => (
          <div key={index} className={CARD}>
            <Skeleton className='h-6 w-3/5 rounded' />
            <Skeleton className='h-4 w-4/5 rounded' />
            <Skeleton className='h-16 w-full rounded-2xl' />
            <Skeleton className='h-11 w-48 rounded-full' />
          </div>
        ))}
      </div>
    </>
  )
}

/** Who can read the loans: the private tag and its sentence. */
function Privacy({ className }: { className: string }) {
  return (
    <p className={`text-muted text-note flex flex-wrap items-center gap-2 ${className}`}>
      <PrivacyTag kind='private' />
      {PRIVACY}
    </p>
  )
}

export interface MyLoansViewProps {
  /** The offers' scan: its reach, and the list's loading and failed states. */
  scan: ScanProgress & { isError: boolean; error: Error | null; refetch: () => unknown }
  /** `loanTotals`; undefined until the scan answers. */
  totals: string[] | undefined
  /** Whether there is a card to show: a loan, or a new proposal, which shows whatever the scan. */
  hasCards: boolean
  /** The cards: the new proposals first (`NewProposalCard`), then the loans (`LoanCard`). */
  children: ReactNode
}

/** The borrower's loans, as cards. */
export default function MyLoansView({ scan, totals, hasCards, children }: MyLoansViewProps) {
  const answered = scan.data !== undefined

  return (
    <div className='flex flex-col gap-7'>
      <BorrowerTitle
        step={2}
        aside={
          <>
            <Privacy className='max-lg:hidden' />
            <ScanNote offers={scan} />
          </>
        }
      >
        My loans
      </BorrowerTitle>

      {answered && scan.isError && (
        <Notice role='alert' className='flex flex-wrap items-center gap-2'>
          <span className='min-w-0 flex-1'>
            Your loans could not be refreshed: {ErrorHandler.describe(scan.error)}
          </span>
          <UiButton size='sm' variant='ghost' onPress={() => void scan.refetch()}>
            Try again
          </UiButton>
        </Notice>
      )}

      {totals !== undefined && totals.length > 0 && (
        <div className='grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5 max-lg:hidden'>
          {totals.map(total => (
            <p
              key={total}
              className='bg-surface font-display text-section rounded-3xl px-6 py-5 font-semibold tabular-nums'
            >
              {total}
            </p>
          ))}
        </div>
      )}

      {hasCards && <ul className={GRID}>{children}</ul>}

      {!answered &&
        (scan.isError ? (
          // A failed scan is never shown as no loans (spec 6.5).
          <OffersLoadError
            title='Your loans couldn’t be loaded'
            error={scan.error ?? new Error('The scan failed.')}
            onRetry={() => void scan.refetch()}
          />
        ) : (
          <CardsSkeleton />
        ))}

      {answered && !hasCards && (
        <div className='bg-surface flex flex-col items-start gap-4 rounded-3xl p-6 sm:p-7'>
          <p className='text-ink-body'>
            You have no loans yet. Choose a lender, or paste the key your lender gave you.
          </p>
          <Link to={RoutePath.Borrow} className={buttonVariants({ variant: 'primary' })}>
            Choose a lender
          </Link>
        </div>
      )}

      <Privacy className='lg:hidden' />
    </div>
  )
}
