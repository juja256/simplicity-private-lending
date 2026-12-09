// The order both offer lists show, the lender's inbox and the borrower's loans. Free of the app's
// environment, unlike `./offerView`, so `./walletOffers` stays loadable in the Node e2e harness.
import type { PrivateOfferItem } from './offerItem'

/** Newest first by the tracking's creation height; offers without tracking go last. */
export function compareItems(a: PrivateOfferItem, b: PrivateOfferItem): number {
  const heightA = a.candidate?.created_at_height ?? -1
  const heightB = b.candidate?.created_at_height ?? -1
  return heightB - heightA || a.txid.localeCompare(b.txid)
}
