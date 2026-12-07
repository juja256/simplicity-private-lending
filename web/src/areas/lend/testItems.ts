// Opened items for the areas' tests: shared by the tests of the book's figures, Review, the loan
// book and Repay. Types only, so importing it pulls in no app module.
import type { PrivateCandidateDetails, PrivateOfferStatus } from '@/api/indexer/private'
import type { PrivateOfferItem } from '@/privateLending/hooks/usePrivateOffers'
import { BLOCKS_PER_DAY } from '@/privateLending/lenderTerms'
import type { OpenedOfferItem } from '@/privateLending/offerView'

/** The tip the items are built around. */
export const TIP = 3_000_000
let nextTxid = 0

/**
 * An opened item with `status`, its expiry `blocksLeft` after `TIP`, created 10 days before it: the
 * lender's, or with `role: 'borrower'` the borrower's. Its collateral asset is `'c'.repeat(64)` and
 * its principal asset `'d'.repeat(64)`: a test of a rule that checks the configured assets mocks
 * the network config with them.
 */
export function item(
  status: PrivateOfferStatus,
  blocksLeft: number,
  amounts: { principal: bigint; collateral: bigint },
  repaymentSpent = false,
  { role = 'lender' }: { role?: PrivateOfferItem['role'] } = {},
): OpenedOfferItem {
  const txid = (nextTxid++).toString(16).padStart(64, '0')
  const candidate = {
    creation_txid: txid,
    status,
    created_at_height: TIP - 10 * BLOCKS_PER_DAY,
    updated_at_height: TIP - 10 * BLOCKS_PER_DAY,
    utxos:
      status === 'repaid'
        ? [
            {
              utxo_type: 'repayment',
              txid,
              vout: 0,
              created_at_height: TIP - BLOCKS_PER_DAY,
              spent_txid: repaymentSpent ? txid : null,
              spent_at_height: repaymentSpent ? TIP : null,
            },
          ]
        : [],
  } as unknown as PrivateCandidateDetails
  return {
    txid,
    role,
    result: 'verified',
    candidate,
    terms: {
      borrowerPublicKey: 'b'.repeat(64),
      borrowerKeyText: 'lk1borrower',
      lenderPublicKey: 'a'.repeat(64),
      lenderKeyText: 'lk1lender',
      collateralAsset: 'c'.repeat(64),
      collateralAmount: amounts.collateral,
      principalAsset: 'd'.repeat(64),
      principalAmount: amounts.principal,
      repaymentAmount: amounts.principal + 1n,
      interest: 1n,
      loanExpirationTime: TIP + blocksLeft,
      borrowerNft: 'e'.repeat(64),
      lenderNft: 'f'.repeat(64),
    },
  }
}
