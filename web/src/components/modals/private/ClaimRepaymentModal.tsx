import { useMemo } from 'react'

import { useAmountFormat } from '@/areas/amountFormat'
import { finalClaim } from '@/areas/lend/bookSummary'
import { finalClaimFigure, repaymentClaimLabel } from '@/areas/lend/loanBook'
import StatusPill from '@/components/StatusPill'
import { finalClaimWeightUnits } from '@/privateLending/actionWeights'
import { closedLoanUtxo, unspentUtxo, utxoOutpoint } from '@/privateLending/candidate'
import { findLenderNft } from '@/privateLending/flows/claimInstallments'
import { buildFinalClaim, closedLoanOutpoint } from '@/privateLending/flows/claimRepayment'
import { useLoan } from '@/privateLending/hooks/useLoan'
import { esploraSpentBy } from '@/privateLending/hooks/usePrivateFlowDeps'
import { loadLoan } from '@/privateLending/loan'
import { selectFeeCoins } from '@/privateLending/wallet'
import { useWallet } from '@/providers/wallet/useWallet'

import PrivateOfferActionShell, {
  type FreshOffer,
  type PrivateOfferActionModalProps,
  type RequiredUtxo,
} from './PrivateOfferActionShell'

/** The closed loan output: the full repayment spends it. */
const CLOSED_LOAN: RequiredUtxo = {
  find: closedLoanUtxo,
  missing: 'The indexer lists no close of this loan: it may have changed since the page loaded.',
}

/**
 * The lender's final claim of a loan the borrower closed by the full repayment: it sweeps the
 * repayment with every installment the lender has not claimed, and burns the lender NFT. It is
 * named by what it pays, "Claim 1.002 TEST", as the loan book's row names it, and says so under
 * "You claim now" before it is signed; "Claim repayment" while the amount is unknown.
 */
export default function ClaimRepaymentModal(props: PrivateOfferActionModalProps) {
  const { item } = props
  const { terms } = item
  const { getLendingKey } = useWallet()
  const fmt = useAmountFormat()
  const { data: loan, isError } = useLoan(item)

  // `utxo` is the last loan output, which the close spent. The outpoints come from the indexer,
  // read again now: the loan is read on chain from the output the close spends at input 1, the
  // lender NFT found by walking forward from the acceptance, and the builder checks the rest.
  const build = async ({ deps, offer, candidate, utxo }: FreshOffer) => {
    const closeTxid = utxo.spent_txid
    if (closeTxid === null) throw new Error('The indexer lists the loan as not closed')
    const loanOutpoint = await closedLoanOutpoint(deps, closeTxid)
    const fresh = await loadLoan(deps, offer, await getLendingKey(), loanOutpoint)
    const unspentInstallments = candidate.utxos
      .filter(installment => installment.utxo_type === 'installment')
      .filter(installment => installment.spent_txid === null)
      .map(utxoOutpoint)
    const lenderNftOutpoint = await findLenderNft(deps, offer, fresh, esploraSpentBy)
    const weightUnits = finalClaimWeightUnits(
      unspentUtxo(candidate, 'repayment') !== undefined,
      unspentInstallments.length,
    )
    const feeCoins = selectFeeCoins(
      deps.walletUtxos(),
      deps.assets.policy,
      weightUnits,
      deps.feeRate,
    )
    return buildFinalClaim(deps, offer, fresh, {
      closeTxid,
      unspentInstallments,
      lenderNftOutpoint,
      feeCoins,
    })
  }

  // The amount is unknown only once an installment was claimed, while the loan that gives its
  // amount is read, or if that read failed.
  const claim = useMemo(() => finalClaim(item, loan, isError), [item, loan, isError])
  const name = repaymentClaimLabel(claim, fmt)
  const { outcome, summary } = useMemo(() => {
    const { value, note } = finalClaimFigure(claim, fmt)
    return {
      outcome: [{ label: 'You claim now', value, ...(note === undefined ? {} : { note }) }],
      summary: [
        { label: 'Repayment', value: fmt.principal(terms.repaymentAmount) },
        { label: 'You claim now', value },
      ],
    }
  }, [claim, terms, fmt])

  return (
    <PrivateOfferActionShell
      {...props}
      kind='private_claim_repayment'
      requires={CLOSED_LOAN}
      title={name}
      chip={<StatusPill tone='good'>Claim</StatusPill>}
      label={name}
      eyebrow={name}
      summary={summary}
      outcome={outcome}
      build={build}
    />
  )
}
