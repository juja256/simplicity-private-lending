import { buttonVariants, Skeleton } from '@heroui/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import Notice from '@/components/Notice'
import { OffersLoadError } from '@/components/OffersLoadError'
import { UiButton } from '@/components/ui/UiButton'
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
   * A column whose cells explain themselves, such as the actions: its label is for screen readers
   * only.
   */
  hideLabel?: boolean
}

/** A cell's padding: 18 px, and 24 px at the row's ends. */
const CELL = 'px-3 py-[18px] align-middle first:pl-6 last:pr-6'

interface CellProps {
  /** Amounts align right, on one line. */
  align?: 'right'
  className?: string
  title?: string
  children: ReactNode
}

/** A row's cell. */
export function Cell({ align, className = '', title, children }: CellProps) {
  const alignClass = align === 'right' ? 'text-right whitespace-nowrap' : 'text-left'
  return (
    <td className={`${CELL} ${alignClass} ${className}`} title={title}>
      {children}
    </td>
  )
}

/**
 * A row's action: a link to a page (a proposal's Review) or a button (a dialog's action, or
 * Discard), with `children` beside it, such as a loan's Messages, and the note why there is none
 * or what it waits for. Beside it wraps under it where the table has no room.
 */
export function ActionCell({
  action,
  note,
  children,
}: {
  action: ActionView | null
  note?: ReactNode
  children?: ReactNode
}) {
  return (
    <td className={`${CELL} text-right`}>
      <div className='flex flex-col items-end gap-1'>
        {(action !== null || children) && (
          <div className='flex flex-wrap items-center justify-end gap-2'>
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
        {note && <span className='text-muted text-note max-w-56'>{note}</span>}
      </div>
    </td>
  )
}

function LedgerHead({ columns }: { columns: LedgerColumn[] }) {
  return (
    <thead>
      <tr className='text-muted text-note'>
        {columns.map(({ label, align, hideLabel }) => (
          <th
            key={label}
            scope='col'
            className={`px-3 py-3.5 font-medium whitespace-nowrap first:pl-6 last:pr-6 ${
              align === 'right' ? 'text-right' : 'text-left'
            }`}
          >
            {hideLabel ? <span className='sr-only'>{label}</span> : label}
          </th>
        ))}
      </tr>
    </thead>
  )
}

/** The table's least width by default, past which it scrolls sideways inside its box. */
const MIN_WIDTH = 'min-w-[1000px]'

/** The table: wide, so that on a phone it scrolls sideways inside its box. */
function Table({
  caption,
  columns,
  minWidth = MIN_WIDTH,
  children,
}: {
  caption?: string
  columns: LedgerColumn[]
  minWidth?: string
  children: ReactNode
}) {
  return (
    // Relative, so that a screen-reader-only label in a far cell does not widen the page.
    <div className='relative overflow-x-auto'>
      <table className={`w-full ${minWidth} border-collapse text-sm tabular-nums`}>
        {caption && <caption className='sr-only'>{caption}</caption>}
        <LedgerHead columns={columns} />
        <tbody className='[&>tr]:border-ground [&>tr]:border-t'>{children}</tbody>
      </table>
    </div>
  )
}

/** Three rows of the table's shape while the scan has not answered. */
function LedgerSkeleton({
  columns,
  minWidth,
  loadingText,
}: {
  columns: LedgerColumn[]
  minWidth?: string
  loadingText: string
}) {
  return (
    <>
      <p role='status' className='sr-only'>
        {loadingText}
      </p>
      <div aria-hidden='true'>
        <Table columns={columns} minWidth={minWidth}>
          {[0, 1, 2].map(row => (
            <tr key={row}>
              {columns.map(({ label, align }) => (
                <td key={label} className={CELL}>
                  <Skeleton
                    className={`h-5 rounded ${align === 'right' ? 'ml-auto w-16' : 'w-28'}`}
                  />
                </td>
              ))}
            </tr>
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
  /** The table's least width, as a class (`min-w-[1000px]` by default). */
  minWidth?: string
  /** The rows, `<tr>` elements with a cell per column. */
  children: ReactNode
}

/**
 * A ledger of the lender's offers in a white box, under an optional header, through the scan's
 * states: loading (rows of the table's shape), failed, empty, or the table, which scrolls
 * sideways inside the box on a phone. A failed refresh keeps the rows already loaded, under a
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
  minWidth,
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
        <LedgerSkeleton columns={columns} minWidth={minWidth} loadingText={loadingText} />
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
          <Table caption={caption} columns={columns} minWidth={minWidth}>
            {children}
          </Table>
        )}
      </>
    )
  })()

  return (
    <div className='bg-surface overflow-hidden rounded-3xl'>
      {header}
      {body}
    </div>
  )
}
