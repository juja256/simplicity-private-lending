import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useBlockHeight } from '@/api/esplora/hooks'
import ClaimInstallmentsModal from '@/components/modals/private/ClaimInstallmentsModal'
import ClaimRepaymentModal from '@/components/modals/private/ClaimRepaymentModal'
import LiquidatePrivateOfferModal from '@/components/modals/private/LiquidatePrivateOfferModal'
import LoanMessagesModal from '@/components/modals/private/LoanMessagesModal'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { useFormatAmount } from '@/hooks/useFormatAmount'
import { useKeyedModal } from '@/hooks/useKeyedModal'
import { useCollateralLeft, useFoundCollaterals } from '@/privateLending/hooks/useCollateralLeft'
import { useDirectory } from '@/privateLending/hooks/useDirectory'
import { type LoanRead, useLoans } from '@/privateLending/hooks/useLoan'
import { useLoanMessages } from '@/privateLending/hooks/useLoanMessages'
import { usePrivateOffers } from '@/privateLending/hooks/usePrivateOffers'
import {
  displayStatus,
  isOpenedOffer,
  type LenderAction,
  lenderSendable,
  offerActionState,
  offerTxState,
  type OpenedOfferItem,
} from '@/privateLending/offerView'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'
import { ErrorHandler } from '@/utils/errorHandler'
import { formatPrincipalUnits } from '@/utils/format'

import { useAmountFormat } from '../amountFormat'
import { bookFigures } from './bookFigures'
import { bookSummary, loanBookFigures } from './bookSummary'
import { shownName } from './displayName'
import {
  defaultLoanFilter,
  type LoanAction,
  loanActions,
  loanCounts,
  type LoanFlags,
  type LoanFormat,
  loanRow,
  loanView,
  parseLoanFilter,
  shownLoans,
} from './loanBook'
import LoanBookView, { LoanRow } from './LoanBookView'

/** The statuses of a loan: accepted once, whatever happened since. */
const LOAN_STATUSES = new Set(['active', 'repaid', 'liquidated'])

/** The console's `AmountFormat`, with the bare numbers of a companion line. */
function useLoanFormat(): LoanFormat {
  const fmt = useAmountFormat()
  const { formatCollateralAmount } = useFormatAmount()
  return {
    ...fmt,
    principalNumber: units => formatPrincipalUnits(units, NETWORK_CONFIG.principalAsset.decimals),
    collateralNumber: formatCollateralAmount,
  }
}

interface ModalRequest {
  action: LenderAction | 'messages'
  item: OpenedOfferItem
  unsentTx?: PrivateTxRecord
}

interface LoanBookRowProps {
  item: OpenedOfferItem
  borrowerName: string | undefined
  /** The loan as read on chain (`useLoans`). */
  read: LoanRead | undefined
  tipHeight: number
  fmt: LoanFormat
  actions: ReturnType<typeof loanActions>
  privateTxs: PrivateTxRecord[]
  onOpen: (request: ModalRequest) => void
  onDiscard: (txid: string) => void
}

/**
 * A loan's row, with what only a loan of its own can read: the collateral it still holds (the
 * lender's search runs in a Web Worker while an installment does not open) and its messages.
 */
function LoanBookRow({
  item,
  borrowerName,
  read,
  tipHeight,
  fmt,
  actions,
  privateTxs,
  onOpen,
  onDiscard,
}: LoanBookRowProps) {
  const loan = read?.figures
  const active = displayStatus(item.candidate) === 'active'
  const collateral = useCollateralLeft(item.terms.collateralAmount, loan, active)
  const { messages } = useLoanMessages(item)
  const row = loanRow(
    {
      item,
      borrowerName,
      figures: loanBookFigures(item, loan),
      collateral,
      ...(read?.error ? { loanError: ErrorHandler.describe(read.error) } : {}),
      messages: messages.length,
      state: offerActionState(
        privateTxs,
        item,
        actions,
        opened => loanView(opened, tipHeight, loan),
        lenderSendable(tipHeight),
      ),
    },
    { tipHeight, fmt },
  )
  const onAction = (action: LoanAction) =>
    action.kind === 'discard'
      ? onDiscard(action.txid)
      : onOpen({ action: action.action, item, unsentTx: action.unsentTx })
  return (
    <LoanRow
      row={row}
      onAction={onAction}
      onMessages={() => onOpen({ action: 'messages', item })}
    />
  )
}

/**
 * The lender's loan book (`LoanBookView`): the accepted offers addressed to the wallet's lending
 * key, active, repaid and closed, with what each repaid, still owes, still holds and has to claim,
 * as read on chain; filtered by `?show=` and the most urgent first. Claim takes the installments
 * that open, Claim repayment sweeps a closed loan, and Liquidate takes an overdue loan's
 * collateral, each in its dialog.
 */
export default function LoanBookPage() {
  const offers = usePrivateOffers()
  const { lookup } = useDirectory()
  const { data: tipHeight } = useBlockHeight()
  const { privateTxs, discardPrivateTx } = usePendingTransactions()
  const fmt = useLoanFormat()
  const [params, setParams] = useSearchParams()
  const { modal, isOpen, open, close } = useKeyedModal<ModalRequest>()

  const loans = useMemo(
    () =>
      (offers.data?.lending ?? [])
        .filter(isOpenedOffer)
        .filter(item => LOAN_STATUSES.has(item.candidate.status)),
    [offers.data],
  )
  const reads = useLoans(loans)
  const read = new Map(
    loans.flatMap(item => {
      const figures = reads.get(item.txid)?.figures
      return figures === undefined ? [] : [[item.txid, figures] as const]
    }),
  )
  // The searches of the active loans only: a closed loan's last output is no state worth one.
  const found = useFoundCollaterals(
    new Map(
      [...read].filter(([txid]) =>
        loans.some(item => item.txid === txid && item.candidate.status === 'active'),
      ),
    ),
  )
  const summary = bookSummary(loans, tipHeight, read, found)
  const actions = loanActions(read, fmt)
  const figuresOf = (item: OpenedOfferItem) => loanBookFigures(item, read.get(item.txid))
  // What a row shows besides its figures, by the row's own rules: this lender's transaction saved
  // and not broadcast, which `offerActionState` offers to broadcast again, and a failed read.
  const txKinds = Object.keys(actions.actionOfKind) as (keyof typeof actions.actionOfKind)[]
  const flagsOf = (item: OpenedOfferItem): LoanFlags => ({
    unsent: offerTxState(privateTxs, item.txid, txKinds)?.state === 'unsent',
    readFailed: reads.get(item.txid)?.error !== undefined,
  })
  const counts = loanCounts(loans, tipHeight, figuresOf, flagsOf)
  const filter = parseLoanFilter(params.get('show')) ?? defaultLoanFilter(counts)
  const answered = offers.data !== undefined

  const renderModal = () => {
    if (modal === null) return null
    const { key, request } = modal
    const props = {
      isOpen,
      item: request.item,
      counterpartyName: shownName(lookup(request.item.terms.borrowerPublicKey)?.display_name),
      unsentTx: request.unsentTx,
      onClose: close,
    }
    switch (request.action) {
      case 'claimInstallments':
        return <ClaimInstallmentsModal key={key} {...props} />
      case 'claimRepayment':
        return <ClaimRepaymentModal key={key} {...props} />
      case 'liquidate':
        return <LiquidatePrivateOfferModal key={key} {...props} />
      case 'messages':
        return <LoanMessagesModal key={key} isOpen={isOpen} item={request.item} onClose={close} />
      case 'accept':
        // Proposals are accepted on their own page: `lenderView` gives no loan this action.
        return null
    }
  }

  return (
    <>
      <LoanBookView
        scan={offers}
        figures={answered ? bookFigures(summary, 'loans', tipHeight, fmt) : undefined}
        // Until the scan answers, nothing is counted: never "no loans" before it did.
        counts={answered ? counts : undefined}
        filter={filter}
        onFilter={show => setParams({ show }, { replace: true })}
      >
        {shownLoans(loans, filter, tipHeight, figuresOf, flagsOf).map(item => (
          <LoanBookRow
            key={item.txid}
            item={item}
            borrowerName={shownName(lookup(item.terms.borrowerPublicKey)?.display_name)}
            read={reads.get(item.txid)}
            tipHeight={tipHeight}
            fmt={fmt}
            actions={actions}
            privateTxs={privateTxs}
            onOpen={open}
            onDiscard={txid =>
              void discardPrivateTx(txid).catch((error: unknown) =>
                console.warn('[LoanBookPage] Could not discard the transaction', error),
              )
            }
          />
        ))}
      </LoanBookView>
      {renderModal()}
    </>
  )
}
