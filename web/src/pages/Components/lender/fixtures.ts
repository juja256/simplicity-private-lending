// The canvas's values for the lender console's fixtures (`/dev/lend/:screen`). Display strings
// only: they need not match the configured assets.
import type { AmountFormat } from '@/areas/lend/amountFormat'
import type { BookSummary } from '@/areas/lend/bookSummary'
import { type TermsPair, unitsToDecimal } from '@/privateLending/lenderTerms'
import type { TermsVerdict } from '@/privateLending/proposalCheck'
import { groupDecimalText } from '@/utils/decimalText'

/** The console's screens with a fixture route. */
export const LENDER_SCREENS = ['proposals', 'review', 'loans', 'profile'] as const

export type LenderScreen = (typeof LENDER_SCREENS)[number]

export function isLenderScreen(value: string | undefined): value is LenderScreen {
  return (LENDER_SCREENS as readonly (string | undefined)[]).includes(value)
}

/** The lender the canvas draws: its directory name and lending key. */
export const FIXTURE_LENDER = {
  name: 'Acme Capital',
  keyText: 'lk1z62a34rmhv6twfwgp6d2cuzxq8crh0s9qphdteadp3357f22mznqxdwenk',
}

/** The wallet slot of the top bar: the principal balance over the collateral's, and the signer. */
export const FIXTURE_WALLET = {
  principal: '48,210 USDt',
  collateral: '0.62 L-BTC',
  signer: 'Jade',
}

/** The proposals that wait, on the Proposals tab. */
export const FIXTURE_WAITING = 3

/** The canvas's pair: USDt against L-BTC, both counting 8 decimals. */
export const FIXTURE_PAIR: TermsPair = {
  principal: { id: '', decimals: 8, symbol: 'USDt' },
  collateral: { id: '', decimals: 8, symbol: 'L-BTC' },
}

/** Amounts in the fixture's pair, as the console writes them. */
export const FIXTURE_FMT: AmountFormat = {
  principal: units =>
    `${groupDecimalText(unitsToDecimal(units, FIXTURE_PAIR.principal.decimals))} ${FIXTURE_PAIR.principal.symbol}`,
  collateral: units =>
    `${groupDecimalText(unitsToDecimal(units, FIXTURE_PAIR.collateral.decimals))} ${FIXTURE_PAIR.collateral.symbol}`,
}

/** The proposal Review shows: the canvas's loan of 5,000 USDt for 90 days against 0.085 L-BTC. */
export const FIXTURE_REVIEW = {
  terms: {
    principalAmount: 500_000_000_000n,
    collateralAmount: 8_500_000n,
    repaymentAmount: 508_630_000_000n,
    loanExpirationTime: 2_843_862,
  },
  figures: { termBlocks: 129_600, aprBps: 700n },
  /** 5,000 USDt over 0.085 L-BTC, written exactly as the page writes it. */
  perCollateral: '58823.52941176',
  createdAt: 2_714_202,
  /** Ten blocks after the creation. */
  tipHeight: 2_714_212,
  /** The tip's time, so the expiry reads "about 2 March 2027". */
  now: Date.UTC(2026, 11, 2, 12),
  /** The lender's terms: 6 % or more, up to 62,000 USDt per L-BTC, 30 to 180 days. */
  ownPair: {
    principal_asset: '',
    collateral_asset: '',
    min_apr_bps: 600,
    max_principal_per_collateral: '6200000000000',
    min_term_days: 30,
    max_term_days: 180,
    min_principal: '100000000000',
    max_principal: '5000000000000',
  },
  borrowerKeyText: 'lk1cgekyj60euaskkfdrjmzzauzz0587r3gq6pjrt3dpmldwnyq57tshmsnwj',
  message:
    'Working capital for the spring inventory. I can repay early if the season goes well; ' +
    'the collateral stays put either way.',
  /** The wallet's principal balance, as the top bar shows it. */
  balance: '48,210 USDt',
}

/** A row of Proposals, as the page writes it, with its verdict and the fixture it reviews in. */
interface FixtureProposal {
  keyText: string
  received: string
  principal: string
  collateral: string
  perCollateral: string
  apr: string
  term: string
  verdict: TermsVerdict
  review: string
}

/**
 * Proposals as the canvas draws them: the book's figures, the lender's terms (Review's, published
 * three hours before `now`) and three proposals, newest first, the last outside two terms.
 */
export const FIXTURE_PROPOSALS = {
  syncedHeight: 2_714_212,
  tipHeight: 2_714_212,
  now: Date.UTC(2026, 11, 2, 12),
  /** Unix seconds. */
  publishedAt: Date.UTC(2026, 11, 2, 9) / 1000,
  summary: {
    waiting: FIXTURE_WAITING,
    active: 12,
    lent: 18_400_000_000_000n,
    collateralHeld: 312_000_000n,
    collateralHeldExact: true,
    dueWithin7Days: 2,
    overdue: 1,
    repaid: 0n,
    claimable: 0n,
  } satisfies BookSummary,
  rows: [
    {
      keyText: FIXTURE_REVIEW.borrowerKeyText,
      received: '10 min ago',
      principal: '5,000 USDt',
      collateral: '0.085 L-BTC',
      perCollateral: '58,823.52941176 USDt',
      apr: '7 %',
      term: '90 days',
      verdict: { kind: 'within' },
      review: '/dev/lend/review',
    },
    {
      keyText: 'lk1g59t70nxe7f9ypejrwh3txsdps3v2njh94c0t0739nqjnv6mjmu2wxdefx',
      received: '2 h ago',
      principal: '12,000 USDt',
      collateral: '0.25 L-BTC',
      perCollateral: '48,000 USDt',
      apr: '6.5 %',
      term: '60 days',
      verdict: { kind: 'within' },
      review: '/dev/lend/review',
    },
    {
      keyText: 'lk1ylehgnsz9za374fvy6vu3tkm5v5xrw3084tjapzk9j5p5j5f6yjvuz3fpt',
      // The canvas's word: the page writes a day's age as "1 day ago" (`formatBlockSpan`).
      received: 'yesterday',
      principal: '30,000 USDt',
      collateral: '0.5 L-BTC',
      perCollateral: '60,000 USDt',
      apr: '5 %',
      term: '14 days',
      verdict: {
        kind: 'outside',
        breaches: ['TermBelowRange', 'AprBelowMinimum'],
        labels: ['term shorter than 30 days', 'APR below 6 %'],
      },
      review: '/dev/lend/review?outside',
    },
  ] satisfies FixtureProposal[],
}
