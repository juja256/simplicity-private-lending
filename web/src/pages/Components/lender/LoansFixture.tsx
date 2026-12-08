// The loan book on the canvas's figures: `/dev/lend/loans`, filtered by `?show=` as the page is,
// with `?empty` for a book without loans, `?loading` before the scan answers and `?messages` for
// rows whose action has its messages beside it, the widest a row gets.
import { useSearchParams } from 'react-router-dom'

import { bookFigures } from '@/areas/lend/bookFigures'
import type { BookSummary } from '@/areas/lend/bookSummary'
import {
  defaultLoanFilter,
  type LoanFilter,
  type LoanRowView,
  parseLoanFilter,
} from '@/areas/lend/loanBook'
import LoanBookView, { LoanRow } from '@/areas/lend/LoanBookView'

import { FIXTURE_LOANS, useFixtureFormat } from './fixtures'

const { syncedHeight, tipHeight, summary, counts } = FIXTURE_LOANS

const EMPTY_SUMMARY: BookSummary = {
  ...summary,
  active: 0,
  lent: 0n,
  collateralHeld: 0n,
  dueWithin7Days: 0,
  overdue: 0,
  repaid: 0n,
  claimable: 0n,
}
const EMPTY_COUNTS: Record<LoanFilter, number> = { attention: 0, active: 0, closed: 0, all: 0 }

export default function LoansFixture() {
  const [params, setParams] = useSearchParams()
  const empty = params.has('empty')
  const loading = params.has('loading')
  const messages = params.has('messages')
  const fmt = useFixtureFormat()

  const shownCounts = empty ? EMPTY_COUNTS : counts
  const filter = parseLoanFilter(params.get('show')) ?? defaultLoanFilter(shownCounts)
  const rows = (empty ? [] : FIXTURE_LOANS.loans)
    .filter(({ filters }) => filter === 'all' || filters.some(value => value === filter))
    .map(
      ({ row, collateral: { left, released } }): LoanRowView => ({
        ...row,
        // What the loan holds over what installments released, as the page writes it.
        collateral: {
          value: fmt.collateral(left),
          under: released === 0n ? 'none released' : `${fmt.collateralNumber(released)} released`,
        },
        messages: messages ? Math.max(row.messages, 2) : row.messages,
      }),
    )

  return (
    <LoanBookView
      scan={{
        data: loading ? undefined : { syncedHeight },
        isFetching: false,
        isError: false,
        error: null,
        refetch: () => undefined,
      }}
      figures={
        loading ? undefined : bookFigures(empty ? EMPTY_SUMMARY : summary, 'loans', tipHeight, fmt)
      }
      counts={loading ? undefined : shownCounts}
      filter={filter}
      onFilter={show =>
        setParams(
          previous => {
            const next = new URLSearchParams(previous)
            next.set('show', show)
            return next
          },
          { replace: true },
        )
      }
    >
      {rows.map(row => (
        <LoanRow key={row.id} row={row} onAction={() => undefined} onMessages={() => undefined} />
      ))}
    </LoanBookView>
  )
}
