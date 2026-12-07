// The canvas's values for the borrower app's fixtures (`/dev/borrow/:screen`). Display strings
// only: they need not match the configured assets.
import type { BorrowerPaths } from '@/areas/borrow/borrowerSteps'
import { BLOCKS_PER_DAY } from '@/privateLending/lenderTerms'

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

/**
 * Propose on the canvas's figures, as the page writes them. Path 1 is the canvas's loan to Acme
 * Capital, 5,000 USDt for 90 days against 0.085 L-BTC at 7 %, within its terms (Review's
 * `ownPair`). Path 2 is the canvas's 20,000 USDt for 90 days against 0.36 L-BTC at 6.5 %, to a key
 * that is not in the directory. The canvas's keys are valid keys.
 */
export const FIXTURE_PROPOSE = {
  directory: {
    name: FIXTURE_LENDER.name,
    keyText: FIXTURE_LENDER.keyText,
    /** Another valid key, pasted by mistake. */
    otherKeyText: 'lk1n3yqzxzunk04v3sv5j298w9e2tvh48r6n0gx4cczsvhfcy7k4ucqrz883f',
    form: { principal: '5000', days: '90', collateral: '0.085', aprPercent: '7' },
    hints: {
      principal: '1,000 to 50,000 USDt',
      days: '30 to 180 days',
      collateral: 'At least 0.08064517 L-BTC for this amount',
      aprPercent: 'At least 6 %',
    },
    summary: {
      repayment: '5,086.30 USDt',
      interest: '86.30 USDt',
      collateral: '0.085 L-BTC',
      repayBy: '2 March 2027',
    },
    outsider: { principal: '5,000 USDt', collateral: '0.085 L-BTC' },
  },
  pasted: {
    keyText: 'lk1uqrzl4yc4qqrky55vdptj6s72cejacg5vvhkf9mmrthltqgmew2qke7pa3',
    form: { principal: '20000', days: '90', collateral: '0.36', aprPercent: '6.5' },
    /** Without terms, only the term has a limit to show. */
    hints: { principal: null, days: '1 to 3,650 days', collateral: null, aprPercent: null },
    /** The same key's hints with Northwind Bank's terms, for `?entry`. */
    entryHints: {
      principal: '10,000 to 250,000 USDt',
      days: '30 to 365 days',
      collateral: 'At least 0.34482759 L-BTC for this amount',
      aprPercent: 'At least 5.5 %',
    },
    summary: {
      repayment: '20,320.55 USDt',
      interest: '320.55 USDt',
      collateral: '0.36 L-BTC',
      repayBy: '2 March 2027',
    },
    outsider: { principal: '20,000 USDt', collateral: '0.36 L-BTC' },
  },
}

/**
 * Repay on the canvas's figures: Acme Capital's loan of 15,295.90 USDt to repay against 0.27 L-BTC,
 * 2,500 USDt paid in one installment, 12,795.90 USDt still owed and 0.22587053 L-BTC still held (by
 * the release rule), due in 74 days, with an installment of 3,000 USDt typed.
 */
export const FIXTURE_REPAY = {
  lenderName: FIXTURE_LENDER.name,
  principal: 1_500_000_000_000n,
  collateral: 27_000_000n,
  repayment: 1_529_590_000_000n,
  paid: 250_000_000_000n,
  owed: 1_279_590_000_000n,
  held: 22_587_053n,
  installments: 1,
  typed: '3000',
  tipHeight: FIXTURE_REVIEW.tipHeight,
  blocksLeft: 74 * BLOCKS_PER_DAY,
  now: FIXTURE_NOW,
}

const TIP = FIXTURE_REVIEW.tipHeight

/**
 * My loans on the canvas's four cards, as the page sorts them: Northwind Bank's 10,000 USDt to
 * receive (6 % for 60 days, due 29 January 2027), Repay's loan from Acme Capital, a proposal of
 * 5,000 USDt to Acme Capital sent 10 minutes ago (Propose's), and Harbor Credit Fund's 2,000 USDt
 * repaid with 2,013.97 USDt (8.5 % for 30 days). Amounts in base units, heights in blocks.
 */
export const FIXTURE_MY_LOANS = {
  tipHeight: TIP,
  now: FIXTURE_NOW,
  syncedHeight: TIP,
  accepted: {
    name: 'Northwind Bank',
    terms: {
      principal: 1_000_000_000_000n,
      collateral: 20_000_000n,
      repayment: 1_009_863_000_000n,
      expiry: TIP + 58 * BLOCKS_PER_DAY,
    },
    createdAt: TIP - 2 * BLOCKS_PER_DAY,
    aprBps: 600n,
    termDays: 60,
  },
  active: {
    name: FIXTURE_REPAY.lenderName,
    terms: {
      principal: FIXTURE_REPAY.principal,
      collateral: FIXTURE_REPAY.collateral,
      repayment: FIXTURE_REPAY.repayment,
      expiry: TIP + FIXTURE_REPAY.blocksLeft,
    },
    createdAt: TIP - 16 * BLOCKS_PER_DAY,
    aprBps: 800n,
    termDays: 90,
    paid: FIXTURE_REPAY.paid,
    owed: FIXTURE_REPAY.owed,
    held: FIXTURE_REPAY.held,
    messages: 2,
  },
  waiting: {
    name: FIXTURE_LENDER.name,
    terms: {
      principal: FIXTURE_REVIEW.terms.principalAmount,
      collateral: FIXTURE_REVIEW.terms.collateralAmount,
      repayment: FIXTURE_REVIEW.terms.repaymentAmount,
      expiry: TIP - 10 + 90 * BLOCKS_PER_DAY,
    },
    createdAt: TIP - 10,
    aprBps: 700n,
    termDays: 90,
  },
  repaid: {
    name: 'Harbor Credit Fund',
    terms: {
      principal: 200_000_000_000n,
      collateral: 3_500_000n,
      repayment: 201_397_000_000n,
      expiry: TIP - 5 * BLOCKS_PER_DAY,
    },
    createdAt: TIP - 35 * BLOCKS_PER_DAY,
    aprBps: 850n,
    termDays: 30,
  },
}
