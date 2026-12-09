// The details of an offer's action dialog (`PrivateOfferActionShell`): what it calls the item, and
// the collateral it holds now. Pure, so tests import it.
import { type CollateralLeft, liquidationCollateralText } from '@/privateLending/collateralFigures'
import type { OfferStatus } from '@/privateLending/offerView'

/**
 * What the details call the item, on either side: a proposal until a lender accepts it (or the
 * borrower cancels it), then a loan.
 */
export function detailsItemName(status: OfferStatus): 'Proposal' | 'Loan' {
  return status === 'pending' || status === 'cancelled' ? 'Proposal' : 'Loan'
}

/**
 * The collateral the item holds now, of `total` locked at its creation, with `format` the
 * collateral's writer: a proposal holds what it locked; an active loan `c_k`, as `left` reads it
 * (`useCollateralLeft`), which is what the liquidation would take, with what installments released;
 * a closed loan nothing, with where it went. While `c_k` is not read, what it is, never `total`.
 */
export function detailsCollateral(
  status: OfferStatus,
  total: bigint,
  left: CollateralLeft,
  format: (amount: bigint) => string,
): { value: string; note?: string } {
  switch (status) {
    case 'pending':
      return { value: format(total) }
    case 'cancelled':
      return { value: format(0n), note: `The cancellation gave back all ${format(total)}.` }
    case 'repaid':
    case 'claimed':
      return { value: format(0n), note: `The full repayment released all ${format(total)}.` }
    case 'liquidated':
      return { value: format(0n), note: 'The liquidation took what it held.' }
    case 'active':
      return left.kind === 'known' && left.released > 0n
        ? {
            value: format(left.left),
            note: `Installments released ${format(left.released)} of the ${format(total)} locked.`,
          }
        : { value: liquidationCollateralText(left, format) }
  }
}
