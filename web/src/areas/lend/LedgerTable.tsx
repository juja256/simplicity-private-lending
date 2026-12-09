import { buttonVariants, Skeleton } from '@heroui/react'
import { createContext, type ReactNode, use } from 'react'
import { Link } from 'react-router-dom'

import Notice from '@/components/Notice'
import { OffersLoadError } from '@/components/OffersLoadError'
import { UiButton } from '@/components/ui/UiButton'
import UnitText from '@/components/UnitText'
import { ErrorHandler } from '@/utils/errorHandler'

import type { ActionView } from '../viewTypes'

/**
 * What the ledger reads of the offers' scan (`usePrivateOffers`): whether it answered, whether it
 * failed and why, and a retry. Plain values, so the dev fixtures can give one.
 */
export interface LedgerScan {
  /** Undefined until the scan's first answer. */
  data: unknown
  isError: boolean
  error: Error | null
  refetch: () => unknown
}

export interface LedgerColumn {
  label: string
  /** Amounts align right. */
  align?: 'right'
  /**
   * What the column holds besides a figure, which decides its place in a row's card: `party`,
   * who the row is with (the borrower), on top of the card without its label; `action`, the row's
   * action, whose cells explain themselves, so its label is for screen readers only, full width at
   * the bottom of the card. Any other column is a label and value pair in the card.
   */
  kind?: 'party' | 'action'
  /** Classes of the column's table cells, such as a least width. */
  className?: string
}

/** A row's cell: what it shows, with a hover text such as why a figure is missing. */
export interface LedgerCell {
  content: ReactNode
  title?: string
}

// The table shows where the ledger's box (the container) is at least 1,150 px wide, in a window
// of 1,214 px or more, up to the console's 1,176 px. With the canvas's figures the tables need
// 1,026 px (Proposals) and 1,048 px (Loan book); the margin holds the widest single addition
// measured, an installment of unknown amount beside a claimable one (1,147 px), or a borrower's
// directory name (1,144 px). In a narrower box each row is a card instead, so its action is never
// beyond the box's edge. Only one of the two forms is displayed, so screen readers read each row
// once. Literal classes, so that Tailwind finds them.
const FORM = {
  tableHead: 'hidden @min-[1150px]:table-header-group',
  tableCell: 'hidden @min-[1150px]:table-cell',
  card: '@min-[1150px]:hidden',
  /** A row's hover colour, on the table only: a card is not a row to follow across. */
  rowHover: '@min-[1150px]:hover:bg-table-row-hover',
  /** The action: full width under a card's figures, and at the cell's end in the table. */
  action: 'items-stretch @min-[1150px]:items-end',
  actionButtons: '*:grow @min-[1150px]:justify-end @min-[1150px]:*:grow-0',
  actionNote: '@min-[1150px]:max-w-56',
} as const

/** The columns of the ledger whose rows are drawn, for `LedgerRow`. */
const ColumnsContext = createContext<LedgerColumn[]>([])

/** A cell's padding: 18 px, and 24 px at the row's ends. */
function cellPadding(index: number, last: number): string {
  return `py-[18px] ${index === 0 ? 'pl-6' : 'pl-3'} ${index === last ? 'pr-6' : 'pr-3'}`
}

/** A column's label and a row's value for it, in the row's card. */
function CardEntry({ column, cell }: { column: LedgerColumn; cell: LedgerCell }) {
  const { label, kind } = column
  if (kind !== undefined) {
    return (
      <div className={`col-span-full ${kind === 'action' ? 'pt-1.5' : ''}`}>
        <dt className='sr-only'>{label}</dt>
        <dd title={cell.title}>{cell.content}</dd>
      </div>
    )
  }
  return (
    <div className='flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1'>
      <dt className='text-muted text-note'>
        <UnitText>{label}</UnitText>
      </dt>
      <dd className='ml-auto text-right' title={cell.title}>
        <UnitText>{cell.content}</UnitText>
      </dd>
    </div>
  )
}

/**
 * A row of the ledger, a cell per column in order: in the table, or as a card where the table
 * does not fit its box, the row's party on top, its figures as label and value pairs, and its
 * action full width at the bottom. Both forms are in the one `<tr>`, so the row's own state is
 * kept once.
 */
export function LedgerRow({ cells }: { cells: LedgerCell[] }) {
  const columns = use(ColumnsContext)
  const last = cells.length - 1
  return (
    <tr className={FORM.rowHover}>
      {cells.map((cell, index) => {
        const column = columns[index]
        const alignClass = column?.align === 'right' ? 'text-right whitespace-nowrap' : 'text-left'
        return (
          <td
            key={column?.label ?? index}
            className={`${FORM.tableCell} ${cellPadding(index, last)} align-middle ${alignClass} ${column?.className ?? ''}`}
            title={cell.title}
          >
            {cell.content}
          </td>
        )
      })}
      <td colSpan={cells.length} className={`${FORM.card} px-4 py-5 sm:px-6`}>
        <dl className='grid grid-cols-1 gap-x-10 gap-y-2.5 @min-[560px]:grid-cols-2 @min-[880px]:grid-cols-3'>
          {cells.map((cell, index) => {
            const column = columns[index] ?? { label: '' }
            return <CardEntry key={column.label || index} column={column} cell={cell} />
          })}
        </dl>
      </td>
    </tr>
  )
}

/**
 * A row's action: a link to a page (a proposal's Review) or a button (a dialog's action, or
 * Discard), with `children` beside it, such as a loan's Messages, and the note why there is none
 * or what it waits for. In the table it sits at the cell's end, and what is beside it wraps under
 * it where the column has no room; in a card each button grows to the card's width.
 */
export function RowAction({
  action,
  note,
  children,
}: {
  action: ActionView | null
  note?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className={`flex flex-col gap-1 ${FORM.action}`}>
      {(action !== null || children) && (
        <div className={`flex flex-wrap items-center gap-2 ${FORM.actionButtons}`}>
          {action?.kind === 'link' && (
            <Link
              to={action.to}
              className={`${buttonVariants({ variant: action.variant })} whitespace-nowrap`}
            >
              {action.label}
            </Link>
          )}
          {action?.kind === 'button' && (
            <UiButton
              variant={action.variant}
              className='whitespace-nowrap'
              onPress={action.onPress}
            >
              {action.label}
            </UiButton>
          )}
          {children}
        </div>
      )}
      {note && <span className={`text-muted text-note ${FORM.actionNote}`}>{note}</span>}
    </div>
  )
}

function LedgerHead({ columns }: { columns: LedgerColumn[] }) {
  return (
    <thead className={FORM.tableHead}>
      <tr className='border-ground text-muted text-note border-b'>
        {columns.map(({ label, align, kind }) => (
          <th
            key={label}
            scope='col'
            className={`px-3 py-3.5 font-medium whitespace-nowrap first:pl-6 last:pr-6 ${
              align === 'right' ? 'text-right' : 'text-left'
            }`}
          >
            {kind === 'action' ? <span className='sr-only'>{label}</span> : label}
          </th>
        ))}
      </tr>
    </thead>
  )
}

/**
 * The table, as wide as its box: its header shows only with the table, and its rows are
 * `LedgerRow`s, drawn as cards where the table does not fit.
 */
function Table({
  caption,
  columns,
  children,
}: {
  caption?: string
  columns: LedgerColumn[]
  children: ReactNode
}) {
  return (
    <table className='w-full border-collapse text-sm tabular-nums'>
      {caption && <caption className='sr-only'>{caption}</caption>}
      <LedgerHead columns={columns} />
      <tbody className='[&>tr]:border-ground [&>tr+tr]:border-t'>
        <ColumnsContext value={columns}>{children}</ColumnsContext>
      </tbody>
    </table>
  )
}

/** Three rows of the table's shape, or cards, while the scan has not answered. */
function LedgerSkeleton({
  columns,
  loadingText,
}: {
  columns: LedgerColumn[]
  loadingText: string
}) {
  return (
    <>
      <p role='status' className='sr-only'>
        {loadingText}
      </p>
      <div aria-hidden='true'>
        <Table columns={columns}>
          {[0, 1, 2].map(row => (
            <LedgerRow
              key={row}
              cells={columns.map(({ align }) => ({
                content: (
                  <Skeleton
                    className={`h-5 rounded ${align === 'right' ? 'ml-auto w-16' : 'w-28'}`}
                  />
                ),
              }))}
            />
          ))}
        </Table>
      </div>
    </>
  )
}

interface LedgerTableProps {
  offers: LedgerScan
  /** What the table lists, for screen readers. */
  caption: string
  columns: LedgerColumn[]
  isEmpty: boolean
  loadingText: string
  /** What an empty list says, with what to do next (spec 6.5). */
  emptyText: ReactNode
  /** Above the table, inside its box: such as the lender's terms. */
  header?: ReactNode
  /** The rows: `LedgerRow`s, or components that draw one. */
  children: ReactNode
}

/**
 * A ledger of the lender's offers in a white box, under an optional header, through the scan's
 * states: loading (rows of the table's shape), failed, empty, or the table, whose rows are cards
 * where the box is too narrow for it. A failed refresh keeps the rows already loaded, under a
 * warning.
 */
export default function LedgerTable({
  offers,
  caption,
  columns,
  isEmpty,
  loadingText,
  emptyText,
  header,
  children,
}: LedgerTableProps) {
  const body = (() => {
    if (offers.data === undefined) {
      return offers.isError ? (
        <div className='p-4 sm:p-6'>
          <OffersLoadError
            error={offers.error ?? new Error('The scan failed.')}
            onRetry={() => void offers.refetch()}
          />
        </div>
      ) : (
        <LedgerSkeleton columns={columns} loadingText={loadingText} />
      )
    }
    return (
      <>
        {offers.isError && (
          <div className='px-4 pt-4 sm:px-6'>
            <Notice role='alert' className='flex flex-wrap items-center justify-between gap-2'>
              <span>The list could not be refreshed: {ErrorHandler.describe(offers.error)}</span>
              <UiButton size='sm' variant='ghost' onPress={() => void offers.refetch()}>
                Try again
              </UiButton>
            </Notice>
          </div>
        )}
        {isEmpty ? (
          <div className='text-muted flex flex-col items-start gap-1 px-6 py-8'>{emptyText}</div>
        ) : (
          // Should a row's figures be wider than the box holds even so, the table scrolls inside
          // it: a region the keyboard reaches, named as the table. Relative, so that a
          // screen-reader-only label in a far cell does not widen the page.
          <div
            role='region'
            aria-label={caption}
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls must take focus, or a keyboard cannot scroll it
            tabIndex={0}
            className='relative overflow-x-auto rounded-3xl focus-visible:-outline-offset-2'
          >
            <Table caption={caption} columns={columns}>
              {children}
            </Table>
          </div>
        )}
      </>
    )
  })()

  return (
    // The container the forms query.
    <div className='bg-surface @container overflow-hidden rounded-3xl'>
      {header}
      {body}
    </div>
  )
}
