import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useBlockHeight } from '@/api/esplora/hooks'
import { getTxExplorerUrl } from '@/api/esplora/utils'
import { useAmountFormat } from '@/areas/amountFormat'
import { shownName } from '@/areas/lend/displayName'
import CancelPrivateOfferModal from '@/components/modals/private/CancelPrivateOfferModal'
import ClaimPrincipalModal from '@/components/modals/private/ClaimPrincipalModal'
import CreatePrivateOfferModal from '@/components/modals/private/CreatePrivateOfferModal'
import { MessagesLink } from '@/components/modals/private/LoanMessagesModal'
import { borrowRepayPath } from '@/constants/routes'
import { useKeyedModal } from '@/hooks/useKeyedModal'
import { privateLendingWasmQueryKey } from '@/privateLending/hooks/queryKeys'
import { useBorrowerOffers } from '@/privateLending/hooks/useBorrowerOffers'
import { useCollateralLeft } from '@/privateLending/hooks/useCollateralLeft'
import { useDirectory } from '@/privateLending/hooks/useDirectory'
import { type LoanRead, useLoans } from '@/privateLending/hooks/useLoan'
import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import { BLOCKS_PER_DAY, termBlocksOf } from '@/privateLending/lenderTerms'
import {
  blockedNote,
  type BorrowerAction,
  borrowerActions,
  borrowerSendable,
  type BorrowerStatus,
  borrowerStatus,
  isOpenedOffer,
  offerActionState,
  offerTxState,
  type OpenedOfferItem,
} from '@/privateLending/offerView'
import { getPrivateLendingWasm, type PrivateLendingWasm } from '@/privateLending/wasm'
import type { PrivateTxKind, PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'
import { ErrorHandler } from '@/utils/errorHandler'

import type { ActionView } from '../viewTypes'
import {
  type CardAction,
  cardFooter,
  cardView,
  loanCard,
  loanTotals,
  newProposalCard,
  totalsLoanOf,
} from './loanCard'
import MyLoansView, { LoanCard, NewProposalCard } from './MyLoansView'
import { loanAmounts } from './proposalForm'
import { PAIR } from './useLenders'

const { principal: PRINCIPAL } = PAIR

const CREATE_TX_KINDS = ['private_create_offer'] as const satisfies readonly PrivateTxKind[]

/** The order of the list: what needs the borrower first, then what waits, then what ended. */
const RANK: Record<BorrowerStatus['kind'], number> = {
  accepted: 0,
  active: 1,
  waiting: 2,
  notAccepted: 3,
  collateralTaken: 4,
  repaid: 5,
  cancelled: 6,
}

function rank(item: PrivateOfferItem, tipHeight: number): number {
  return isOpenedOffer(item) ? RANK[borrowerStatus(item, tipHeight).kind] : 7
}

/** Soonest expiry first among live loans; the most recent first among those that ended. */
function compare(a: PrivateOfferItem, b: PrivateOfferItem, tipHeight: number): number {
  const byRank = rank(a, tipHeight) - rank(b, tipHeight)
  if (byRank !== 0) return byRank
  const expiryA = a.terms?.loanExpirationTime ?? 0
  const expiryB = b.terms?.loanExpirationTime ?? 0
  return rank(a, tipHeight) < RANK.collateralTaken ? expiryA - expiryB : expiryB - expiryA
}

/** The APR the loan's amounts give over `termBlocks`; undefined when it cannot be counted. */
function aprOf(
  wasm: PrivateLendingWasm | undefined,
  item: OpenedOfferItem,
  termBlocks: number,
): bigint | undefined {
  if (wasm === undefined || termBlocks <= 0) return undefined
  try {
    return wasm.aprBps(item.terms.principalAmount, item.terms.repaymentAmount, termBlocks)
  } catch {
    // A `bad-input` error of a display rule: the loan line leaves the APR out.
    return undefined
  }
}

/** The borrower's actions that open a dialog: Repay opens its own page (`borrowRepayPath`). */
type DialogAction = Exclude<BorrowerAction, 'repay'>

type ModalRequest =
  | { kind: 'action'; action: DialogAction; item: OpenedOfferItem; unsentTx?: PrivateTxRecord }
  | { kind: 'create'; unsentTx: PrivateTxRecord }

interface MyLoanCardProps {
  item: PrivateOfferItem
  lenderName: string | undefined
  /** The loan as read on chain (`useLoans`). */
  read: LoanRead | undefined
  tipHeight: number
  /** When the tip was read: the card's dates count from it. */
  nowMs: number
  /** For the APR of the loan line; undefined while it loads. */
  wasm: PrivateLendingWasm | undefined
  privateTxs: PrivateTxRecord[]
  onOpen: (request: ModalRequest) => void
  onDiscard: (txid: string) => void
}

/**
 * One loan's card, with what only a loan of its own can read: the collateral it released and still
 * holds while it is active (the borrower reads it with the loan, with no search). Repay, and
 * "Broadcast again" for a saved payment, link to the loan's Repay page, which finds the saved
 * payment itself; the other actions open their dialogs.
 */
function MyLoanCard({
  item,
  lenderName,
  read,
  tipHeight,
  nowMs,
  wasm,
  privateTxs,
  onOpen,
  onDiscard,
}: MyLoanCardProps) {
  const fmt = useAmountFormat()
  const loan = read?.figures
  const opened = isOpenedOffer(item) ? item : null
  const terms = opened?.terms
  const status = opened ? borrowerStatus(opened, tipHeight, loan) : null
  // A closed loan's last loan output is no longer the borrower's collateral.
  const collateral = useCollateralLeft(
    terms?.collateralAmount ?? 0n,
    status?.kind === 'active' ? loan : undefined,
    false,
  )
  const createdAt = opened?.candidate.created_at_height
  const termBlocks =
    opened && createdAt !== undefined ? termBlocksOf(opened.terms.loanExpirationTime, createdAt) : 0
  const card = loanCard(
    {
      status,
      terms: terms && {
        principal: terms.principalAmount,
        collateral: terms.collateralAmount,
        repayment: terms.repaymentAmount,
        expiry: terms.loanExpirationTime,
      },
      createdAt,
      aprBps: opened ? aprOf(wasm, opened, termBlocks) : undefined,
      termDays: termBlocks > 0 ? termBlocks / BLOCKS_PER_DAY : undefined,
      loan,
      loanError: read?.error && ErrorHandler.describe(read.error),
      collateral,
      name: lenderName,
      lenderKey: terms?.lenderKeyText,
      tipHeight,
      nowMs,
      blockedNote: blockedNote(item),
    },
    PAIR,
    fmt,
  )
  // Repay names what the loan still owes, the repayment until the loan is read.
  const owed = loan?.remaining ?? terms?.repaymentAmount
  const actions = borrowerActions(
    terms && owed !== undefined ? loanAmounts(terms.principalAmount, owed, PRINCIPAL) : null,
  )
  const { action, note, isProcessing } = cardFooter(
    offerActionState(
      privateTxs,
      item,
      actions,
      own => cardView(own, tipHeight, loan),
      borrowerSendable(tipHeight),
    ),
    blockedNote(item),
  )

  const actionView = (cardAction: CardAction): ActionView => {
    const { label, variant } = cardAction
    switch (cardAction.kind) {
      case 'repay':
        return { kind: 'link', to: borrowRepayPath(item.txid), label, variant }
      case 'discard':
        return { kind: 'button', label, variant, onPress: () => onDiscard(cardAction.txid) }
      case 'open': {
        const { action: dialog, item: own, unsentTx } = cardAction
        return {
          kind: 'button',
          label,
          variant,
          onPress: () => onOpen({ kind: 'action', action: dialog, item: own, unsentTx }),
        }
      }
    }
  }

  return (
    <LoanCard
      card={card}
      action={action && actionView(action)}
      note={note}
      isProcessing={isProcessing}
      messages={opened && <MessagesLink item={opened} />}
    />
  )
}

/**
 * The borrower's loans (`MyLoansView`): one card per proposal it made, found in its wallet, with its
 * lender, its figures, its status and the one action that applies now (cancel, receive the
 * principal, repay in installments or in full on the Repay page), or "Broadcast again" for a
 * transaction this browser signed but did not send; and the totals over them.
 */
export default function MyLoansPage() {
  const offers = useBorrowerOffers()
  const { lookup } = useDirectory()
  // The tip, and when it was read: a card's dates count from that time, at a block a minute, so
  // they hold on a page left open while blocks come (F13).
  const { data: tipHeight, dataUpdatedAt: tipReadAt } = useBlockHeight()
  const { privateTxs, discardPrivateTx } = usePendingTransactions()
  const { modal, isOpen, open, close } = useKeyedModal<ModalRequest>()
  const { data: wasm } = useQuery({
    queryKey: privateLendingWasmQueryKey(),
    queryFn: getPrivateLendingWasm,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  const items = useMemo(
    () => [...(offers.data?.items ?? [])].sort((a, b) => compare(a, b, tipHeight)),
    [offers.data, tipHeight],
  )
  const lenderName = (item: PrivateOfferItem) =>
    item.terms ? shownName(lookup(item.terms.lenderPublicKey)?.display_name) : undefined
  const opened = useMemo(() => items.filter(isOpenedOffer), [items])
  const loans = useLoans(opened)

  // Creations from this browser until the scan lists them (their own txid is the offer's), shown
  // whatever state the scan is in: an unsent one must stay reachable.
  const newProposals = privateTxs
    .filter(
      record =>
        record.kind === 'private_create_offer' && !items.some(item => item.txid === record.txid),
    )
    .flatMap(record => {
      const txState = offerTxState(privateTxs, record.txid, CREATE_TX_KINDS)
      return txState ? [txState] : []
    })

  const discard = (txid: string) =>
    void discardPrivateTx(txid).catch((error: unknown) =>
      console.warn('[MyLoans] Could not discard the transaction', error),
    )

  const totals =
    offers.data === undefined
      ? undefined
      : loanTotals(
          items.flatMap(item => totalsLoanOf(item, tipHeight, loans.get(item.txid)?.figures) ?? []),
          PAIR,
        )

  const renderModal = () => {
    if (modal === null) return null
    const { key, request } = modal
    if (request.kind === 'create') {
      return (
        <CreatePrivateOfferModal
          key={key}
          isOpen={isOpen}
          unsentTx={request.unsentTx}
          onClose={close}
        />
      )
    }
    const props = {
      isOpen,
      item: request.item,
      counterpartyName: lenderName(request.item),
      unsentTx: request.unsentTx,
      onClose: close,
    }
    switch (request.action) {
      case 'cancel':
        return <CancelPrivateOfferModal key={key} {...props} />
      case 'claimPrincipal':
        return <ClaimPrincipalModal key={key} {...props} />
    }
  }

  return (
    <>
      <MyLoansView
        scan={offers}
        totals={totals}
        hasCards={newProposals.length > 0 || items.length > 0}
      >
        {newProposals.map(txState => {
          const { record } = txState
          const { action, ...view } = newProposalCard(txState, tipHeight)
          return (
            <NewProposalCard
              key={record.txid}
              {...view}
              txUrl={getTxExplorerUrl(record.txid)}
              action={
                action === 'broadcast'
                  ? {
                      kind: 'button',
                      label: 'Broadcast again',
                      variant: 'secondary',
                      onPress: () => open({ kind: 'create', unsentTx: record }),
                    }
                  : action === 'discard'
                    ? {
                        kind: 'button',
                        label: 'Discard',
                        variant: 'secondary',
                        onPress: () => discard(record.txid),
                      }
                    : null
              }
            />
          )
        })}
        {items.map(item => (
          <MyLoanCard
            key={item.txid}
            item={item}
            lenderName={lenderName(item)}
            read={loans.get(item.txid)}
            tipHeight={tipHeight}
            nowMs={tipReadAt}
            wasm={wasm}
            privateTxs={privateTxs}
            onOpen={open}
            onDiscard={discard}
          />
        ))}
      </MyLoansView>
      {renderModal()}
    </>
  )
}
