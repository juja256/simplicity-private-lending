import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { useBlockHeight } from '@/api/esplora/hooks'
import { useAmountFormat } from '@/areas/amountFormat'
import Notice from '@/components/Notice'
import { OffersLoadError } from '@/components/OffersLoadError'
import { UiButton } from '@/components/ui/UiButton'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { RoutePath } from '@/constants/routes'
import { privateLendingWasmQueryKey } from '@/privateLending/hooks/queryKeys'
import { useDirectory } from '@/privateLending/hooks/useDirectory'
import { usePrivateOffers } from '@/privateLending/hooks/usePrivateOffers'
import {
  findPairTerms,
  maxPrincipalPerCollateralToDisplay,
  type TermsPair,
} from '@/privateLending/lenderTerms'
import type { OfferStatus, OpenedOfferItem } from '@/privateLending/offerView'
import { getPrivateLendingWasm } from '@/privateLending/wasm'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'
import { ErrorHandler } from '@/utils/errorHandler'

import { proposalFigures } from '../proposalFigures'
import { useCreationHeights } from '../useCreationHeights'
import AcceptPanel from './AcceptPanel'
import { type AcceptState, type ReviewEntry, reviewEntry } from './reviewEntry'
import { receivedLine, reviewFacts, reviewTitle } from './reviewFacts'
import ReviewView, { BackToProposals, ReviewSkeleton } from './ReviewView'
import { termRows, uncheckedPill } from './termRows'

const PAIR: TermsPair = {
  collateral: NETWORK_CONFIG.collateralAsset,
  principal: NETWORK_CONFIG.principalAsset,
}

/** What became of a proposal that is no longer pending, in the lender's words. */
function notPendingText(status: OfferStatus): string {
  switch (status) {
    case 'active':
      return "You accepted this proposal. It's in your loan book."
    case 'repaid':
      return "You accepted this proposal, and the borrower repaid the loan. It's in your loan book."
    case 'claimed':
      return "You accepted this proposal; the loan was repaid and claimed. It's in your loan book."
    case 'liquidated':
      return "You accepted this proposal; the loan was liquidated. It's in your loan book."
    case 'cancelled':
      return 'The borrower cancelled this proposal and took the collateral back.'
    case 'pending':
      return 'This proposal still waits for you.'
  }
}

/**
 * What the Accept panel shows while it holds a run (`held`) and the page no longer lists the
 * proposal as open: the run is shown as it goes, and a form it returns to offers nothing.
 */
function heldAccept(entry: Exclude<ReviewEntry, { kind: 'open' }>): AcceptState {
  switch (entry.kind) {
    case 'not-pending':
      return { kind: 'closed', note: notPendingText(entry.status) }
    case 'missing':
      return { kind: 'closed', note: "This proposal isn't among those addressed to you." }
    case 'loading':
    case 'failed':
      return { kind: 'waiting', note: 'Waiting for the list of your proposals.' }
  }
}

/** A page that says what became of the proposal, with where to go next. */
function ReviewNote({ children, links }: { children: ReactNode; links?: ReactNode }) {
  return (
    <div className='flex flex-col gap-6'>
      <BackToProposals />
      <div className='bg-surface flex flex-col items-start gap-3 rounded-3xl px-6 py-10'>
        <p className='text-reading'>{children}</p>
        {links}
      </div>
    </div>
  )
}

/** The page for a proposal it cannot open: the scan loading or failed, or the proposal gone. */
function EntryNote({
  entry,
  offers,
}: {
  entry: Exclude<ReviewEntry, { kind: 'open' }>
  offers: ReturnType<typeof usePrivateOffers>
}) {
  switch (entry.kind) {
    case 'loading':
      return <ReviewSkeleton />
    case 'failed':
      return (
        <div className='flex flex-col gap-6'>
          <BackToProposals />
          <OffersLoadError
            title='Couldn’t load your proposals'
            error={offers.error ?? new Error('The scan failed.')}
            onRetry={() => void offers.refetch()}
          />
        </div>
      )
    case 'missing':
      return <ReviewNote>This proposal isn&apos;t among those addressed to you.</ReviewNote>
    case 'not-pending':
      return (
        <ReviewNote
          links={
            entry.status === 'cancelled' ? undefined : (
              <Link
                to={RoutePath.LendLoans}
                className='text-private-text inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline'
              >
                Loan book
              </Link>
            )
          }
        >
          {notPendingText(entry.status)}
        </ReviewNote>
      )
  }
}

/**
 * Review: one proposal addressed to the wallet's lending key, opened and checked against the
 * lender's own terms, with the Accept panel. Keyed by the proposal's txid (`ReviewPage`), so
 * nothing typed or ticked carries over to another proposal.
 *
 * Once a run starts in the Accept panel, the page holds the proposal (`held`) and keeps the panel
 * mounted until "Done", whatever the scan or this browser's records say meanwhile: the
 * acceptance moves the proposal to `processing`, then the indexer to `active`, while the stepper
 * still runs.
 */
function Review({ offerTxid }: { offerTxid: string }) {
  const offers = usePrivateOffers()
  const { own, ownQuery, lookup } = useDirectory({ ownEntry: true })
  const { data: tipHeight } = useBlockHeight()
  const { privateTxs, privateTxsLoaded } = usePendingTransactions()
  const wasmQuery = useQuery({
    queryKey: privateLendingWasmQueryKey(),
    queryFn: getPrivateLendingWasm,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  const wasm = wasmQuery.data
  const fmt = useAmountFormat()
  const navigate = useNavigate()
  // Set as a run starts, never cleared: the page is keyed by the proposal.
  const [held, setHeld] = useState<OpenedOfferItem | null>(null)
  // The page's clock, for the expiry's date: read once.
  const [now] = useState(() => Date.now())

  const entry = reviewEntry({
    txid: offerTxid,
    offers: { data: offers.data?.lending, isError: offers.isError },
    tipHeight,
    privateTxs,
    txsLoaded: privateTxsLoaded,
  })
  // The proposal shown: the open one, or the one a run holds whatever the entry says now.
  const shown =
    entry.kind === 'open'
      ? { item: entry.item, accept: entry.accept }
      : held && { item: held, accept: heldAccept(entry) }
  const item = shown?.item

  // Only a proposal found among the wallet's goes to esplora, never the address's text.
  const creation = useCreationHeights(item === undefined ? [] : [item.txid]).get(offerTxid)
  const createdAt = creation?.kind === 'confirmed' ? creation.height : undefined
  const figures =
    wasm === undefined || item === undefined
      ? undefined
      : proposalFigures(wasm, item.terms, createdAt, own?.check, PAIR)

  if (shown === null || item === undefined) {
    return entry.kind === 'open' ? null : <EntryNote entry={entry} offers={offers} />
  }

  const { accept } = shown
  const { terms } = item
  const ownCheck = own?.check
  const ownPair = ownCheck?.status === 'verified' ? findPairTerms(ownCheck.terms, PAIR) : undefined
  const ownFailed = own === undefined && ownQuery.isError
  // Without the lender's terms or the app's loan rules, the proposal cannot be checked.
  const checkFailed = ownFailed || wasmQuery.isError
  const verdict = figures?.verdict
  const check =
    figures !== undefined && verdict !== undefined
      ? termRows(
          verdict,
          ownPair,
          {
            principal: terms.principalAmount,
            perCollateral:
              figures.principalPerCollateral === null
                ? null
                : maxPrincipalPerCollateralToDisplay(
                    figures.principalPerCollateral,
                    PAIR.principal.decimals,
                    PAIR.collateral.decimals,
                  ),
            aprBps: figures.aprBps,
            termBlocks: figures.termBlocks,
          },
          PAIR,
          fmt,
        )
      : {
          pill: uncheckedPill(
            checkFailed,
            creation === undefined || creation.kind === 'confirmed' ? undefined : creation.kind,
          ),
          rows: [],
        }
  const borrowerName = lookup(terms.borrowerPublicKey)?.display_name

  return (
    <ReviewView
      title={reviewTitle(terms.principalAmount, figures?.termBlocks, fmt)}
      received={receivedLine(tipHeight, item.candidate.created_at_height, creation)}
      facts={reviewFacts(terms, figures, tipHeight, now, fmt)}
      check={check}
      borrower={{
        keyText: terms.borrowerKeyText,
        ...(borrowerName === undefined ? {} : { name: borrowerName }),
        ...(terms.message === undefined
          ? {}
          : { message: { txid: item.txid, text: terms.message } }),
      }}
      notice={
        checkFailed && (
          <Notice role='alert' className='flex flex-wrap items-center justify-between gap-2'>
            <span>
              Your terms, or the app&apos;s loan rules, could not be loaded, so this proposal cannot
              be checked against them:{' '}
              {ErrorHandler.describe(ownFailed ? ownQuery.error : wasmQuery.error)}
            </span>
            <UiButton
              size='sm'
              variant='ghost'
              onPress={() => {
                if (ownFailed) void ownQuery.refetch()
                if (wasmQuery.isError) void wasmQuery.refetch()
              }}
            >
              Try again
            </UiButton>
          </Notice>
        )
      }
      accept={
        <AcceptPanel
          item={item}
          accept={accept}
          verdict={verdict}
          started={held !== null}
          onStart={() => setHeld(current => current ?? item)}
          onDone={() => void navigate(RoutePath.LendProposals)}
        />
      }
    />
  )
}

/** The route `/lend/proposals/:offerTxid`: Review, remounted for each proposal. */
export default function ReviewPage() {
  const { offerTxid = '' } = useParams()
  return <Review key={offerTxid} offerTxid={offerTxid} />
}
