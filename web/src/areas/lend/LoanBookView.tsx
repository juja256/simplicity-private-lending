// The loan book as the canvas draws it (`Lend-LoanBook`): the title with the scan's reach, the
// book's figures, the filters with their counts, then the table of loans, the most urgent first,
// and the note on collateral under it. The view takes its data as props and reads no provider, so
// the dev fixtures (`/dev/lend/loans`) render it as the page does.
import type { ReactNode } from 'react'

import LendingKey from '@/components/LendingKey'
import { ScanNote, type ScanProgress } from '@/components/ScanNote'
import StatusPill from '@/components/StatusPill'
import { UiButton } from '@/components/ui/UiButton'
import UnitText from '@/components/UnitText'
import { GROUP_LOCALE } from '@/utils/decimalText'
import { MISSING_FIGURE } from '@/utils/format'

import type { ActionView, FigureView } from '../viewTypes'
import BookFigures, { BookFiguresSkeleton } from './BookFigures'
import LedgerTable, {
  type LedgerColumn,
  LedgerRow,
  type LedgerScan,
  RowAction,
} from './LedgerTable'
import type { LoanAction, LoanFilter, LoanRowView, StackedFigure } from './loanBook'

const FOCUS_RING =
  'focus-visible:outline-focus focus-visible:outline-2 focus-visible:outline-offset-2'

const FILTERS: { filter: LoanFilter; label: string }[] = [
  { filter: 'attention', label: 'Needs attention' },
  { filter: 'active', label: 'Active' },
  { filter: 'closed', label: 'Closed' },
  { filter: 'all', label: 'All' },
]

/** What a filter with no loan says, with what happens next (spec 6.5). */
const EMPTY_TEXT: Record<Exclude<LoanFilter, 'all'>, string> = {
  attention: 'Nothing needs your attention.',
  active: 'No active loans.',
  closed: 'No closed loans yet.',
}
const EMPTY_BOOK = 'No loans yet. A proposal you accept appears here once it confirms.'

// Paired figures stack in one cell, a figure over its muted companion, so that a row fits the
// console's width at 1280 px with every column shown.
const COLUMNS: LedgerColumn[] = [
  { label: 'Borrower', kind: 'party' },
  { label: 'Lent', align: 'right' },
  { label: 'Repaid', align: 'right' },
  { label: 'Collateral', align: 'right' },
  { label: 'Claimable', align: 'right' },
  { label: 'Status' },
  { label: 'Action', kind: 'action' },
]

function Missing() {
  return <span className='text-muted'>{MISSING_FIGURE}</span>
}

/** A figure over its muted companion line, aligned right. */
function Stacked({ figure, strong }: { figure: StackedFigure; strong?: boolean }) {
  const { value, under, underTitle, live } = figure
  return (
    <div className='flex flex-col items-end'>
      {value === MISSING_FIGURE ? (
        <Missing />
      ) : (
        <span className={strong ? 'font-semibold' : undefined}>
          <UnitText>{value}</UnitText>
        </span>
      )}
      {under !== undefined && (
        <span
          className='text-muted text-note'
          title={underTitle}
          {...(live ? { role: 'status' } : {})}
        >
          {under}
        </span>
      )}
    </div>
  )
}

/**
 * What the lender can claim: the amount it reads, and "amount unknown" for installments it cannot
 * open, which only the final claim takes.
 */
function Claimable({ claimable }: { claimable: LoanRowView['claimable'] }) {
  if (claimable === null) return <Missing />
  const unknown = claimable.unknown && (
    <span
      className='text-muted'
      title='An installment that does not open with your key: the final claim takes it.'
    >
      amount unknown
    </span>
  )
  if (claimable.amount === null) return unknown
  return claimable.unknown ? (
    <>
      <UnitText>{claimable.amount}</UnitText> + {unknown}
    </>
  ) : (
    <UnitText>{claimable.amount}</UnitText>
  )
}

function actionView(action: LoanAction | null, onAction: (action: LoanAction) => void) {
  if (action === null) return null
  const { label, variant } = action
  return { kind: 'button', label, variant, onPress: () => onAction(action) } satisfies ActionView
}

interface LoanRowProps {
  row: LoanRowView
  /** Opens the action's dialog, or discards a saved transaction. */
  onAction: (action: LoanAction) => void
  /** Opens the loan's messages. */
  onMessages: () => void
}

/** A loan's row, or its card: its figures, its status, its action and its messages. */
export function LoanRow({ row, onAction, onMessages }: LoanRowProps) {
  const { readError } = row
  const nothing = row.action === null && row.messages === 0 && !row.note
  return (
    <LedgerRow
      cells={[
        { content: <LendingKey keyText={row.borrower.keyText} name={row.borrower.name} /> },
        { content: <Stacked figure={row.lent} strong /> },
        { content: <Stacked figure={row.repaid} />, title: readError },
        { content: <Stacked figure={row.collateral} />, title: readError },
        { content: <Claimable claimable={row.claimable} />, title: readError },
        {
          content: (
            <span title={row.status.title}>
              <StatusPill tone={row.status.tone}>{row.status.text}</StatusPill>
            </span>
          ),
        },
        {
          content: (
            <RowAction action={actionView(row.action, onAction)} note={row.note}>
              {row.messages > 0 ? (
                <UiButton variant='tertiary' className='whitespace-nowrap' onPress={onMessages}>
                  Messages ({row.messages})
                </UiButton>
              ) : nothing ? (
                <Missing />
              ) : undefined}
            </RowAction>
          ),
        },
      ]}
    />
  )
}

/** The filters as a group of pressed buttons, each with its count. */
function Filters({
  counts,
  filter,
  onFilter,
}: {
  counts: Record<LoanFilter, number>
  filter: LoanFilter
  onFilter: (filter: LoanFilter) => void
}) {
  return (
    <div
      role='group'
      aria-label='Show loans'
      className='bg-surface grid grid-cols-2 gap-1 rounded-3xl p-1 sm:inline-flex sm:rounded-full'
    >
      {FILTERS.map(({ filter: value, label }) => {
        const pressed = value === filter
        return (
          <button
            key={value}
            type='button'
            aria-pressed={pressed}
            onClick={() => onFilter(value)}
            className={`min-h-11 cursor-pointer rounded-full px-4 text-sm whitespace-nowrap transition-colors motion-reduce:transition-none ${FOCUS_RING} ${
              pressed
                ? 'bg-foreground text-background font-semibold'
                : 'text-ink-body hover:bg-surface-quiet'
            }`}
          >
            {label}{' '}
            <span className='tabular-nums'>{counts[value].toLocaleString(GROUP_LOCALE)}</span>
          </button>
        )
      })}
    </div>
  )
}

export interface LoanBookViewProps {
  /** The offers' scan: its reach, and the table's loading and failed states. */
  scan: LedgerScan & ScanProgress
  /** `bookFigures(…, 'loans', …)`; undefined until the scan answers. */
  figures: FigureView[] | undefined
  /** `loanCounts`; undefined until the scan answers. */
  counts: Record<LoanFilter, number> | undefined
  /** The filter shown: `?show=`, or `defaultLoanFilter`. */
  filter: LoanFilter
  onFilter: (filter: LoanFilter) => void
  /** The loans in `filter`, the most urgent first: `LoanRow` elements. */
  children: ReactNode
}

/** The lender's loan book, with its figures and filters. */
export default function LoanBookView({
  scan,
  figures,
  counts,
  filter,
  onFilter,
  children,
}: LoanBookViewProps) {
  const bookEmpty = counts?.all === 0
  const shown = counts?.[filter] ?? 0

  return (
    <div className='flex flex-col gap-7'>
      <header className='flex flex-wrap items-end justify-between gap-x-6 gap-y-2'>
        <h1 className='text-title-phone sm:text-title font-display font-bold'>Loan book</h1>
        <ScanNote offers={scan} />
      </header>

      {figures !== undefined ? (
        <BookFigures figures={figures} />
      ) : (
        // A failed scan shows no figures: never zero loans (spec 6.5).
        !scan.isError && <BookFiguresSkeleton count={5} />
      )}

      <div className='flex flex-col gap-4'>
        {counts !== undefined && !bookEmpty && (
          <div className='flex flex-wrap items-center justify-between gap-x-6 gap-y-3'>
            <Filters counts={counts} filter={filter} onFilter={onFilter} />
            <p className='text-muted text-note'>Sorted by what’s most urgent</p>
          </div>
        )}

        <LedgerTable
          offers={scan}
          caption='Your loans'
          columns={COLUMNS}
          isEmpty={shown === 0}
          loadingText='Scanning for your loans…'
          emptyText={<p>{bookEmpty || filter === 'all' ? EMPTY_BOOK : EMPTY_TEXT[filter]}</p>}
        >
          {children}
        </LedgerTable>

        <p className='text-muted text-sm'>
          Collateral shows what the loan still holds, with what installments have given back to the
          borrower. Liquidation takes what it still holds, with any installment you haven’t claimed.
        </p>
      </div>
    </div>
  )
}
