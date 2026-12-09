import { type ReactNode, useMemo } from 'react'

import { useBlockHeight } from '@/api/esplora/hooks'
import type { PrivateUtxoType } from '@/api/indexer/private'
import DetailsPanel, { type DetailRow } from '@/components/DetailsPanel'
import LendingKey from '@/components/LendingKey'
import { OfferStatusChip } from '@/components/OfferStatusChip'
import type { TransactionSummaryRow } from '@/components/TransactionModal'
import type { UiButtonProps } from '@/components/ui/UiButton'
import { useFormatAmount } from '@/hooks/useFormatAmount'
import type { AsyncUpdatedPset, UpdatedPset } from '@/lwk/transaction'
import type { CollateralLeft } from '@/privateLending/collateralFigures'
import { useCollateralLeft } from '@/privateLending/hooks/useCollateralLeft'
import { useLoan } from '@/privateLending/hooks/useLoan'
import {
  type FreshOffer,
  type RequiredUtxo,
  useOfferExecute,
} from '@/privateLending/hooks/useOfferExecute'
import {
  counterpartyOf,
  displayStatus,
  expiryLabel,
  type OpenedOfferItem,
} from '@/privateLending/offerView'
import type { OfferActionKind, PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { truncateAddress } from '@/utils/format'

import { detailsCollateral, detailsItemName } from './offerDetails'
import PrivateTxShell from './PrivateTxShell'

// The modals import what a build gets from here, beside the modal's props.
export type { FreshOffer, RequiredUtxo } from '@/privateLending/hooks/useOfferExecute'

/** What every private offer action modal takes. */
export interface PrivateOfferActionModalProps {
  isOpen: boolean
  item: OpenedOfferItem
  /** The counterparty's directory name, if it is listed. */
  counterpartyName?: string
  /**
   * A transaction of this action saved by an earlier attempt that no broadcast accepted: the
   * modal opens on broadcasting it again, as saved.
   */
  unsentTx?: PrivateTxRecord
  onClose: () => void
}

interface PrivateOfferActionShellProps<TSummary> extends PrivateOfferActionModalProps {
  kind: OfferActionKind
  /**
   * The UTXO the action spends: nothing is built unless the indexer lists it unspent now. Or the
   * one a `RequiredUtxo` finds, which must be listed now.
   */
  requires: PrivateUtxoType | RequiredUtxo
  title: string
  chip: ReactNode
  label: string
  variant?: UiButtonProps['variant']
  eyebrow: string
  summary: TransactionSummaryRow[]
  disabled?: boolean
  /** Shown under the offer details, such as why the action is disabled. */
  notice?: ReactNode
  /**
   * What the action pays, at the end of the details before it is signed, such as the final
   * claim's "You claim now": `summary` shows only once it runs.
   */
  outcome?: DetailRow[]
  build: (fresh: FreshOffer) => Promise<UpdatedPset<TSummary> | AsyncUpdatedPset<TSummary>>
  /**
   * Must resolve before the transaction is broadcast, after signing and on a retry, such as a
   * check of the tip: when it throws, nothing is broadcast.
   */
  beforeBroadcast?: () => Promise<void>
  /** Why a saved transaction can no longer be broadcast: the modal offers only "Discard". */
  unsentBlockedNote?: string | null
}

const NO_ROWS: DetailRow[] = []
const UNKNOWN_COLLATERAL: CollateralLeft = { kind: 'unknown' }

function OfferDetails({
  item,
  counterpartyName,
  outcome = NO_ROWS,
}: {
  item: OpenedOfferItem
  counterpartyName?: string
  outcome?: DetailRow[]
}) {
  const { formatCollateralDisplay, formatPrincipalAmount } = useFormatAmount()
  const { data: tipHeight } = useBlockHeight()
  const { terms, candidate } = item
  const status = displayStatus(candidate)
  // What an active loan holds now, `c_k`, read with the loan or found by the lender's search, as
  // Liquidate's summary reads it; a closed loan's last read is from before its close.
  const loan = useLoan(item)
  const active = status === 'active'
  const found = useCollateralLeft(terms.collateralAmount, active ? loan.data : undefined, active)
  const held = loan.isError ? UNKNOWN_COLLATERAL : found
  const collateral = detailsCollateral(
    status,
    terms.collateralAmount,
    held,
    formatCollateralDisplay,
  )

  const rows = useMemo<DetailRow[]>(() => {
    const counterparty = counterpartyOf(item)
    // The borrower app says "lender key"; its loans list shows the status.
    const isBorrower = counterparty.role === 'lender'
    const rows: DetailRow[] = [
      {
        label: detailsItemName(status),
        value: truncateAddress(item.txid),
        copyValue: item.txid,
      },
      {
        label: isBorrower ? 'Lender key' : 'Borrower',
        value: <LendingKey keyText={counterparty.keyText} name={counterpartyName} />,
      },
      {
        label: 'Collateral',
        value: collateral.value,
        ...(collateral.note === undefined ? {} : { note: collateral.note }),
      },
      { label: 'Principal', value: formatPrincipalAmount(terms.principalAmount) },
      { label: 'Repayment', value: formatPrincipalAmount(terms.repaymentAmount) },
      {
        label: 'Interest',
        value: formatPrincipalAmount(terms.interest),
        note: 'The repayment minus the principal.',
      },
      {
        label: isBorrower ? 'Term ends at block' : 'Expiry block',
        value: expiryLabel(terms.loanExpirationTime, status, tipHeight),
      },
    ]
    return isBorrower
      ? [...rows, ...outcome]
      : [...rows, { label: 'Status', value: <OfferStatusChip status={status} /> }, ...outcome]
  }, [
    item,
    terms,
    counterpartyName,
    outcome,
    collateral.value,
    collateral.note,
    formatPrincipalAmount,
    tipHeight,
    status,
  ])

  return <DetailsPanel rows={rows} />
}

/**
 * An action on a private offer: the offer's details, then on confirm the build of
 * `useOfferExecute`, from what is read at that moment. Broadcast failures are handled by
 * `PrivateTxShell`.
 */
export default function PrivateOfferActionShell<TSummary>({
  isOpen,
  item,
  counterpartyName,
  unsentTx,
  onClose,
  kind,
  requires,
  build,
  beforeBroadcast,
  outcome,
  ...shell
}: PrivateOfferActionShellProps<TSummary>) {
  const execute = useOfferExecute({ item, kind, requires, build, beforeBroadcast })

  return (
    <PrivateTxShell
      {...shell}
      isOpen={isOpen}
      unsentTx={unsentTx}
      execute={execute}
      beforeBroadcast={beforeBroadcast}
      onClose={onClose}
    >
      <OfferDetails item={item} counterpartyName={counterpartyName} outcome={outcome} />
    </PrivateTxShell>
  )
}
