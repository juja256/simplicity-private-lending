// The canvas's values for the borrower app's fixtures (`/dev/borrow/:screen`). Display strings
// only: they need not match the configured assets.
import type { BorrowerPaths } from '@/areas/borrow/borrowerSteps'

import { FIXTURE_LENDER, FIXTURE_PAIR, FIXTURE_PROPOSALS, FIXTURE_REVIEW } from '../lender/fixtures'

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

const HOUR_SECONDS = 3_600

/** The time the fixtures are seen at, as in the lender console's. */
const FIXTURE_NOW = FIXTURE_PROPOSALS.now

/**
 * The directory Choose a lender shows: the canvas's three lenders, with the times their terms were
 * published (Unix seconds), and one more entry hidden because its terms don't verify. Acme Capital
 * is the console's lender, with its terms; the other keys are valid keys, not the canvas's.
 */
export const FIXTURE_DIRECTORY = {
  now: FIXTURE_NOW,
  /** USDt against L-BTC, both counting 8 decimals. */
  pair: FIXTURE_PAIR,
  lenders: [
    {
      name: FIXTURE_LENDER.name,
      keyText: FIXTURE_LENDER.keyText,
      terms: FIXTURE_REVIEW.ownPair,
      publishedAt: FIXTURE_NOW / 1000 - 3 * HOUR_SECONDS,
    },
    {
      name: 'Northwind Bank',
      keyText: 'lk1laurg2n8000jpnefxvq3pzzu2ep5hkkkrlrsedqqa2p8q30drp8qe9pa7c',
      // From 5.5 %, up to 58,000 USDt per L-BTC, 30 to 365 days, 10,000 to 250,000 USDt.
      terms: {
        principal_asset: '',
        collateral_asset: '',
        min_apr_bps: 550,
        max_principal_per_collateral: '5800000000000',
        min_term_days: 30,
        max_term_days: 365,
        min_principal: '1000000000000',
        max_principal: '25000000000000',
      },
      publishedAt: FIXTURE_NOW / 1000 - 30 * HOUR_SECONDS,
    },
    {
      name: 'Harbor Credit Fund',
      keyText: 'lk1rvvmkkx32yxu2e7vg6azplur4e9306fw57hreygep3nks0s6lkeq0h639j',
      // From 8 %, up to 65,000 USDt per L-BTC, 7 to 90 days, 500 to 20,000 USDt.
      terms: {
        principal_asset: '',
        collateral_asset: '',
        min_apr_bps: 800,
        max_principal_per_collateral: '6500000000000',
        min_term_days: 7,
        max_term_days: 90,
        min_principal: '50000000000',
        max_principal: '2000000000000',
      },
      publishedAt: FIXTURE_NOW / 1000 - 4 * 24 * HOUR_SECONDS,
    },
  ],
  hiddenCount: 1,
}
