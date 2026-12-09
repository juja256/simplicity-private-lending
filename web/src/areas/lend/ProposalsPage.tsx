import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { useBlockHeight } from '@/api/esplora/hooks'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { privateLendingWasmQueryKey } from '@/privateLending/hooks/queryKeys'
import { useFoundCollaterals } from '@/privateLending/hooks/useCollateralLeft'
import { useDirectory } from '@/privateLending/hooks/useDirectory'
import { useLoans } from '@/privateLending/hooks/useLoan'
import { usePrivateOffers } from '@/privateLending/hooks/usePrivateOffers'
import type { TermsPair } from '@/privateLending/lenderTerms'
import {
  isOpenedOffer,
  LENDER_ACTION_LABELS,
  type LenderAction,
  lenderSendable,
  lenderView,
  type OfferActions,
  offerActionState,
  type OpenedOfferItem,
} from '@/privateLending/offerView'
import { getPrivateLendingWasm } from '@/privateLending/wasm'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'

import { useAmountFormat } from '../amountFormat'
import { bookFigures } from './bookFigures'
import { bookSummary } from './bookSummary'
import { shownName } from './displayName'
import { proposalFigures } from './proposalFigures'
import { ownTermsView, proposalRows, proposalsHeading } from './proposalRows'
import ProposalsView, { YourTerms } from './ProposalsView'
import { type CreationHeight, useCreationHeights } from './useCreationHeights'

/** A proposal is accepted here; the loan book tracks the rest. */
const PROPOSAL_ACTIONS: OfferActions<LenderAction, 'private_accept_offer'> = {
  labels: LENDER_ACTION_LABELS,
  danger: 'liquidate',
  actionOfKind: { private_accept_offer: 'accept' },
}

const PAIR: TermsPair = {
  collateral: NETWORK_CONFIG.collateralAsset,
  principal: NETWORK_CONFIG.principalAsset,
}

/** The block a creation confirmed in, by esplora; undefined until esplora reports it. */
function confirmedHeight(height: CreationHeight | undefined): number | undefined {
  return height?.kind === 'confirmed' ? height.height : undefined
}

/**
 * The lender's proposals (`ProposalsView`): the book's figures, the lender's own terms, then the
 * pending offers addressed to the wallet's lending key, newest first, each checked against those
 * terms as its key signed them. Review opens the proposal's own page, which warns about a proposal
 * outside the terms; nothing is accepted without it.
 */
export default function ProposalsPage() {
  const offers = usePrivateOffers()
  const { own, ownQuery, lookup } = useDirectory({ ownEntry: true })
  const { data: tipHeight } = useBlockHeight()
  const { privateTxs, discardPrivateTx } = usePendingTransactions()
  const { data: wasm, isError: wasmFailed } = useQuery({
    queryKey: privateLendingWasmQueryKey(),
    queryFn: getPrivateLendingWasm,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  const fmt = useAmountFormat()
  // The page's clock, for when the terms were published: read once.
  const [now] = useState(() => Date.now())

  const lending = useMemo(() => offers.data?.lending ?? [], [offers.data])
  const opened = useMemo(() => lending.filter(isOpenedOffer), [lending])
  const proposals = useMemo(
    () =>
      opened
        .filter(item => item.candidate.status === 'pending')
        .sort((a, b) => b.candidate.created_at_height - a.candidate.created_at_height),
    [opened],
  )
  // Each term counts from the creation's block as esplora reports it, never the indexer's height.
  const proposalTxids = useMemo(() => proposals.map(item => item.txid), [proposals])
  const creationHeights = useCreationHeights(proposalTxids)
  const figures = useMemo(
    () =>
      new Map(
        wasm === undefined
          ? []
          : proposals.map(item => [
              item.txid,
              proposalFigures(
                wasm,
                item.terms,
                confirmedHeight(creationHeights.get(item.txid)),
                own?.check,
                PAIR,
                fmt,
              ),
            ]),
      ),
    [wasm, proposals, creationHeights, own, fmt],
  )
  // The collateral the active loans hold: read with each loan, or found by the lender's search,
  // which the loan book shares; the figures say "at most" until every one is known.
  const activeLoans = useMemo(
    () => opened.filter(item => item.candidate.status === 'active'),
    [opened],
  )
  const reads = useLoans(activeLoans)
  const loanFigures = new Map(
    activeLoans.flatMap(item => {
      const figures = reads.get(item.txid)?.figures
      return figures === undefined ? [] : [[item.txid, figures] as const]
    }),
  )
  const found = useFoundCollaterals(loanFigures)
  const summary = bookSummary(opened, tipHeight, loanFigures, found)
  const unopened = lending.length - opened.length
  const ownFailed = own === undefined && ownQuery.isError
  // Without the lender's terms or the app's loan rules, no proposal can be checked.
  const checkFailed = ownFailed || wasmFailed
  const borrowerName = (item: OpenedOfferItem) =>
    shownName(lookup(item.terms.borrowerPublicKey)?.display_name)
  const rows = proposalRows(
    proposals.map(item => ({
      item,
      figures: figures.get(item.txid),
      creationHeight: creationHeights.get(item.txid),
      borrowerName: borrowerName(item),
      state: offerActionState(
        privateTxs,
        item,
        PROPOSAL_ACTIONS,
        opened => lenderView(opened, tipHeight),
        lenderSendable(tipHeight),
      ),
    })),
    { tipHeight, checkFailed, pair: PAIR, fmt },
  )

  return (
    <ProposalsView
      // Until the scan answers, nothing is counted: never "No proposals" before it did.
      heading={offers.data === undefined ? 'Proposals' : proposalsHeading(summary.waiting)}
      scan={offers}
      figures={
        offers.data === undefined ? undefined : bookFigures(summary, 'proposals', tipHeight, fmt)
      }
      terms={
        <YourTerms
          terms={ownTermsView(own, ownFailed, PAIR, now)}
          pair={PAIR}
          error={ownQuery.error}
          onRetry={() => void ownQuery.refetch()}
        />
      }
      collateralSymbol={PAIR.collateral.symbol}
      rows={rows}
      onDiscard={txid =>
        void discardPrivateTx(txid).catch((error: unknown) =>
          console.warn('[ProposalsPage] Could not discard the transaction', error),
        )
      }
      unopened={unopened}
    />
  )
}
