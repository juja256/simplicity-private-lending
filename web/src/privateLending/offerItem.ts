// An offer as both lists show it, the lender's inbox (`usePrivateOffers`) and the borrower's loans
// (`useBorrowerOffers`). Free of the app's environment, so `./walletOffers` stays loadable in the
// Node e2e harness.
import type { OfferTracking } from './candidate'
import type { OfferRole } from './scan'

/** An offer's terms for display, opened through the gate in this session and never stored. */
export interface PrivateOfferTerms {
  /** x-only keys, hex, and their `lk1` texts. */
  borrowerPublicKey: string
  borrowerKeyText: string
  lenderPublicKey: string
  lenderKeyText: string
  collateralAsset: string
  collateralAmount: bigint
  principalAsset: string
  principalAmount: bigint
  repaymentAmount: bigint
  /** `repaymentAmount − principalAmount`, the only interest to show (never the rate in bps). */
  interest: bigint
  /** The loan's expiry, a block height. */
  loanExpirationTime: number
  borrowerNft: string
  lenderNft: string
  /** The borrower's message to the lender, part of the signed terms; undefined for none. */
  message?: string
}

export interface PrivateOfferItem {
  /** The creation txid. */
  txid: string
  role: OfferRole
  result: 'verified' | 'invalid'
  /** Why an invalid offer is invalid: a wasm or gate code. Invalid offers get no actions. */
  code?: string
  /**
   * The offer's tracking (status, outpoints), for display: the indexer's candidate for a lender's
   * offer, the chain walk for a borrower's (`walkOffer`). Untrusted, and null if the indexer does
   * not know the offer, or the chain does not show its creation confirmed.
   */
  candidate: OfferTracking | null
  /**
   * The terms of a verified offer, or null for an invalid one, or if opening it again failed
   * (then it gets no actions either).
   */
  terms: PrivateOfferTerms | null
}
