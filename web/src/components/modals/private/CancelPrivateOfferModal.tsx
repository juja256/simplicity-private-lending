import { useMemo } from 'react'

import { useBlockHeight } from '@/api/esplora/hooks'
import StatusPill from '@/components/StatusPill'
import { useFormatAmount } from '@/hooks/useFormatAmount'
import { CANCEL_WEIGHT_UNITS } from '@/privateLending/actionWeights'
import { borrowerNftOutpoint } from '@/privateLending/candidate'
import { buildPrivateCancellation } from '@/privateLending/flows/cancellation'
import { canStillAccept } from '@/privateLending/offerView'
import { selectFeeCoins, walletReceiver } from '@/privateLending/wallet'

import PrivateOfferActionShell, {
  type FreshOffer,
  type PrivateOfferActionModalProps,
} from './PrivateOfferActionShell'

/**
 * The borrower cancels a pending offer: both NFTs are burned and the collateral comes back. It
 * shows in the borrower's words: a proposal, cancelled to take the collateral back.
 */
export default function CancelPrivateOfferModal(props: PrivateOfferActionModalProps) {
  const { item } = props
  const { terms } = item
  const { formatCollateralDisplay } = useFormatAmount()
  const { data: tipHeight } = useBlockHeight()
  // Past its term the lender can no longer accept it: it expired.
  const expired = tipHeight > 0 && !canStillAccept(terms, tipHeight)

  // The indexer must still list the pending offer unspent (`requires`). The builder spends output
  // 3 and the lender NFT lock of the creation the gate verified, and requires the borrower NFT at
  // the outpoint given.
  const build = async ({ deps, offer, candidate }: FreshOffer) => {
    const feeCoins = selectFeeCoins(
      deps.walletUtxos(),
      deps.assets.policy,
      CANCEL_WEIGHT_UNITS,
      deps.feeRate,
    )
    return buildPrivateCancellation(deps, offer, {
      borrowerNftOutpoint: borrowerNftOutpoint(item.txid, candidate),
      feeCoins,
      collateralReceiver: walletReceiver(deps),
    })
  }

  const summary = useMemo(
    () => [
      { label: 'Collateral back to you', value: formatCollateralDisplay(terms.collateralAmount) },
    ],
    [terms, formatCollateralDisplay],
  )

  return (
    <PrivateOfferActionShell
      {...props}
      kind='private_cancel_offer'
      requires='pending_offer'
      title='Cancel and take collateral back'
      chip={
        <StatusPill tone={expired ? 'neutral' : 'warning'}>
          {expired ? 'Expired' : 'Not accepted yet'}
        </StatusPill>
      }
      label='Cancel and take collateral back'
      variant='danger-soft'
      eyebrow='Cancel and take collateral back'
      summary={summary}
      build={build}
    />
  )
}
