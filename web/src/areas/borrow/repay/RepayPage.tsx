import { type ReactNode, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { useBlockHeight } from '@/api/esplora/hooks'
import { type AmountFormat, useAmountFormat } from '@/areas/amountFormat'
import { shownName } from '@/areas/lend/displayName'
import type { FigureView } from '@/areas/viewTypes'
import { OffersLoadError } from '@/components/OffersLoadError'
import { RoutePath } from '@/constants/routes'
import { useReadError } from '@/hooks/useReadError'
import { useDirectory } from '@/privateLending/hooks/useDirectory'
import { type LoanFigures, useLoan } from '@/privateLending/hooks/useLoan'
import { usePrivateOffers } from '@/privateLending/hooks/usePrivateOffers'
import {
  type BorrowerStatus,
  borrowerStatus,
  type OpenedOfferItem,
} from '@/privateLending/offerView'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'

import {
  type ClosedStatus,
  loanReadNote,
  panelFigures,
  type PayState,
  type RepayEntry,
  repayEntry,
  type RepayEntryInput,
  type SavedWithoutLoan,
} from './repayEntry'
import { dueLine, loanSoFar } from './repayFacts'
import RepayPanel from './RepayPanel'
import RepayView, { BackToLoans, LoanNote, RepaySkeleton, SavedPaymentView } from './RepayView'
import SavedPaymentPanel from './SavedPaymentPanel'

const MISSING_TEXT = "This loan isn't among yours."

/** The page without the loan, with a payment this browser saved to reach. */
type SavedEntry = Extract<RepayEntry, { kind: 'failed' | 'unopened' }> & {
  saved: SavedWithoutLoan
}

function hasSaved(entry: RepayEntry): entry is SavedEntry {
  return (entry.kind === 'failed' || entry.kind === 'unopened') && entry.saved !== null
}

/** What became of a loan that takes no payment, in the borrower's words. */
function closedText(status: ClosedStatus): string {
  switch (status.kind) {
    case 'waiting':
      return "The lender hasn't accepted this proposal yet."
    case 'notAccepted':
      return 'Its term passed before the lender accepted.'
    case 'repaid':
      return 'You repaid this loan.'
    case 'cancelled':
      return 'You cancelled this proposal.'
    case 'collateralTaken':
      return 'The lender took the collateral: this loan can no longer be repaid.'
  }
}

/**
 * What the payment panel shows while it holds a run (`held`) and the page no longer lists the loan
 * as open: the run is shown as it goes, and a form it returns to offers nothing.
 */
function heldPay(entry: Exclude<RepayEntry, { kind: 'open' }>): PayState {
  switch (entry.kind) {
    case 'closed':
      return { kind: 'blocked', note: closedText(entry.status) }
    case 'missing':
      return { kind: 'blocked', note: MISSING_TEXT }
    case 'unopened':
      return { kind: 'blocked', note: entry.note }
    case 'loading':
    case 'failed':
      return { kind: 'waiting', note: 'Waiting for the list of your loans.' }
  }
}

/** A page that says what became of the loan, under the link back to My loans. */
function RepayNote({ children }: { children: ReactNode }) {
  return (
    <div className='flex flex-col gap-6'>
      <BackToLoans />
      <LoanNote>{children}</LoanNote>
    </div>
  )
}

/** Why the loan's page cannot open without the loan: the scan failed, or its terms did not open. */
function WithoutLoanNote({
  entry,
  offers,
}: {
  entry: Extract<RepayEntry, { kind: 'failed' | 'unopened' }>
  offers: ReturnType<typeof usePrivateOffers>
}) {
  return entry.kind === 'failed' ? (
    <OffersLoadError
      title='Couldn’t load your loans'
      error={offers.error ?? new Error('The scan failed.')}
      onRetry={() => void offers.refetch()}
    />
  ) : (
    <LoanNote>{entry.note}</LoanNote>
  )
}

/**
 * The page for a loan it cannot open: the scan loading or failed, the loan's terms not opened, the
 * loan gone or closed.
 */
function EntryNote({
  entry,
  offers,
}: {
  entry: Exclude<RepayEntry, { kind: 'open' }>
  offers: ReturnType<typeof usePrivateOffers>
}) {
  switch (entry.kind) {
    case 'loading':
      return <RepaySkeleton />
    case 'failed':
    case 'unopened':
      return (
        <div className='flex flex-col gap-6'>
          <BackToLoans />
          <WithoutLoanNote entry={entry} offers={offers} />
        </div>
      )
    case 'missing':
      return <RepayNote>{MISSING_TEXT}</RepayNote>
    case 'closed':
      return <RepayNote>{closedText(entry.status)}</RepayNote>
  }
}

/**
 * The loan so far, while the loan takes payments (active, or accepted with its principal waiting),
 * or why it shows none: a loan that ended is reached here only for a payment this browser saved or
 * sends, and its last loan output is no longer the borrower's debt or collateral.
 */
function soFarOf(
  item: OpenedOfferItem,
  status: BorrowerStatus,
  read: { figures?: LoanFigures; error?: Error },
  fmt: AmountFormat,
): { soFar: FigureView[]; soFarNote?: string } {
  if (status.kind !== 'active' && status.kind !== 'accepted') {
    return { soFar: [], soFarNote: closedText(status) }
  }
  const { figures, error } = read
  if (figures?.remaining !== undefined) {
    return {
      soFar: loanSoFar(
        {
          paid: figures.paid,
          owed: figures.remaining,
          total: item.terms.collateralAmount,
          held: figures.collateral,
        },
        fmt,
      ),
    }
  }
  return {
    soFar: [],
    soFarNote:
      figures !== undefined
        ? 'What this loan still owes is unknown.'
        : error !== undefined
          ? 'The loan could not be read.'
          : 'Reading the loan…',
  }
}

/**
 * One loan, read on chain (`useLoan` takes its item), with its payment panel. `item` is the loan
 * the page lists, or the one a run holds: the panel's figures then stay those of the state the
 * run paid on, as the loan moves to its next output under the stepper.
 */
function RepayLoan({
  item,
  input,
  tipReadAt,
  started,
  onStart,
}: {
  item: OpenedOfferItem
  input: Omit<RepayEntryInput, 'loan'>
  /** When the tip was read: the due date counts from it. */
  tipReadAt: number
  started: boolean
  onStart: () => void
}) {
  const loanQuery = useLoan(item)
  // kept through the retries every 30 seconds, which would otherwise show "Reading the loan…"
  const loanError = useReadError(loanQuery)
  const figures = loanQuery.data
  const { lookup } = useDirectory()
  const fmt = useAmountFormat()
  const navigate = useNavigate()

  const entry = repayEntry({ ...input, loan: { figures, error: loanError } })
  const pay = entry.kind === 'open' ? entry.pay : heldPay(entry)
  const status = borrowerStatus(item, input.tipHeight, figures)
  const blocksLeft = status.kind === 'active' ? status.blocksLeft : null
  const lenderName = shownName(lookup(item.terms.lenderPublicKey)?.display_name)

  return (
    <RepayView
      lenderName={lenderName}
      due={dueLine(blocksLeft, tipReadAt)}
      overdue={blocksLeft !== null && blocksLeft <= 0}
      {...soFarOf(item, status, { figures, error: loanError }, fmt)}
      panel={
        <RepayPanel
          item={item}
          pay={pay}
          // None of a loan that ended, as the left column shows none (`soFarOf`).
          loan={panelFigures(status, figures)}
          loanError={loanError}
          loanRead={loanReadNote(status, loanError)}
          lenderName={lenderName}
          started={started}
          onStart={onStart}
          onDone={() => void navigate(RoutePath.BorrowLoans)}
        />
      }
    />
  )
}

/**
 * Repay: one of the borrower's loans, with its payment panel. Keyed by the loan's txid
 * (`RepayPage`), so nothing typed carries over to another loan.
 *
 * Once a run starts in the panel, the page holds the loan (`held`) and keeps the panel mounted
 * until "Done", whatever the scan or this browser's records say meanwhile: the payment moves to
 * `processing`, then the indexer to the loan's next output or to `repaid`, while the stepper
 * still runs.
 *
 * Without the loan (the scan failed, or its terms did not open this sync), a payment this browser
 * saved and did not send is still reached, in a reduced panel that only broadcasts it again or
 * discards it (`SavedPaymentPanel`). Once its broadcast starts, the page holds that entry
 * (`heldSaved`) until "Done" in the same way: the record turns `processing`, or the scan recovers,
 * while its stepper still runs.
 */
function Repay({ offerTxid }: { offerTxid: string }) {
  const offers = usePrivateOffers()
  // The tip, and when it was read: the due date counts from that time, at a block a minute, so it
  // holds on a page left open while blocks come (F13).
  const { data: tipHeight, dataUpdatedAt: tipReadAt } = useBlockHeight()
  const { privateTxs, privateTxsLoaded } = usePendingTransactions()
  const navigate = useNavigate()
  // Set as a run starts, never cleared: the page is keyed by the loan.
  const [held, setHeld] = useState<OpenedOfferItem | null>(null)
  const [heldSaved, setHeldSaved] = useState<SavedEntry | null>(null)

  const input = {
    txid: offerTxid,
    offers: { data: offers.data?.borrowing, isError: offers.isError },
    tipHeight,
    privateTxs,
    txsLoaded: privateTxsLoaded,
  }
  // Whether the page opens the loan does not depend on its read, which needs the loan's item:
  // `RepayLoan` reads it, and decides the panel with it.
  const entry = repayEntry({ ...input, loan: {} })
  const saved = heldSaved ?? (hasSaved(entry) ? entry : null)
  if (held === null && saved !== null) {
    return (
      <SavedPaymentView
        alert={<WithoutLoanNote entry={saved} offers={offers} />}
        panel={
          <SavedPaymentPanel
            saved={saved.saved}
            onStart={() => setHeldSaved(current => current ?? saved)}
            onDone={() => void navigate(RoutePath.BorrowLoans)}
          />
        }
      />
    )
  }
  const item = held ?? (entry.kind === 'open' ? entry.item : null)
  if (item === null) {
    return entry.kind === 'open' ? null : <EntryNote entry={entry} offers={offers} />
  }
  return (
    <RepayLoan
      item={item}
      input={input}
      tipReadAt={tipReadAt}
      started={held !== null}
      onStart={() => setHeld(current => current ?? item)}
    />
  )
}

/** The route `/borrow/loans/:offerTxid/repay`: Repay, remounted for each loan. */
export default function RepayPage() {
  const { offerTxid = '' } = useParams()
  return <Repay key={offerTxid} offerTxid={offerTxid} />
}
