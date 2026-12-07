// The canvas's values for the borrower app's fixtures (`/dev/borrow/:screen`). Display strings
// only: they need not match the configured assets.
import type { BorrowerPaths } from '@/areas/borrow/borrowerSteps'

/** The borrower app's screens with a fixture route. */
export const BORROWER_SCREENS = ['lenders', 'propose', 'propose-key', 'loans', 'repay'] as const

export type BorrowerScreen = (typeof BORROWER_SCREENS)[number]

export function isBorrowerScreen(value: string | undefined): value is BorrowerScreen {
  return (BORROWER_SCREENS as readonly (string | undefined)[]).includes(value)
}

/** The steps' links, to the fixtures of Choose a lender and My loans. */
export const FIXTURE_PATHS: BorrowerPaths = {
  choose: '/dev/borrow/lenders',
  loans: '/dev/borrow/loans',
}

/**
 * The wallet slot of the top bar: the principal balance over the collateral's, and the button's
 * text, the signer from 1024 px and the receive address, as the button cuts it, below.
 */
export const FIXTURE_WALLET = {
  principal: '1,200 USDt',
  collateral: '0.41 L-BTC',
  signer: 'Seed phrase',
  address: 'tlq1qq...x7k2pq',
}
