// The canvas's values for the lender console's fixtures (`/dev/lend/:screen`). Display strings
// only: they need not match the configured assets. Collateral amounts are base units, which the
// fixtures write in the Balance unit the wallet menu chose (`useFixtureFormat`), as the app does.
import { type CollateralInput, collateralInput } from '@/areas/collateralInput'
import type { BookSummary } from '@/areas/lend/bookSummary'
import type { LoanFilter, LoanFormat, LoanRowView } from '@/areas/lend/loanBook'
import type { PillView } from '@/areas/viewTypes'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { BLOCKS_PER_DAY, type TermsPair } from '@/privateLending/lenderTerms'
import type { TermsVerdict } from '@/privateLending/proposalCheck'
import type { PolicyAssetDenomination } from '@/providers/assetDenomination/constants'
import { useAssetDenomination } from '@/providers/assetDenomination/useAssetDenomination'
import { formatCollateralUnits, formatHeight, formatPrincipalUnits } from '@/utils/format'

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

/**
 * The wallet slot of the top bar: the principal balance over the collateral's (0.62 L-BTC, in base
 * units), and the signer.
 */
export const FIXTURE_WALLET = {
  principal: '48,210 USDt',
  collateral: 62_000_000n,
  signer: 'Jade',
}

/** The proposals that wait, on the Proposals tab. */
export const FIXTURE_WAITING = 3

/** The canvas's pair: USDt against L-BTC, both counting 8 decimals. */
export const FIXTURE_PAIR: TermsPair = {
  principal: { id: '', decimals: 8, symbol: 'USDt' },
  collateral: { id: '', decimals: 8, symbol: 'L-BTC' },
}

/**
 * Amounts in the fixture's pair, as the app writes them in `denomination` (`useFormatAmount`): the
 * collateral in L-BTC, or in the app's sats unit (`"8,500,000 tLsats"`), with the bare numbers of
 * a companion line.
 */
export function fixtureFormat(denomination: PolicyAssetDenomination): LoanFormat {
  const { principal, collateral } = FIXTURE_PAIR
  const unit = denomination === 'sats' ? NETWORK_CONFIG.policyAssetSatsUnit : collateral.symbol
  const collateralNumber = (units: bigint) =>
    formatCollateralUnits(units, denomination === 'sats' ? 0 : collateral.decimals)
  return {
    principal: units => `${formatPrincipalUnits(units, principal.decimals)} ${principal.symbol}`,
    collateral: units => `${collateralNumber(units)} ${unit}`,
    principalNumber: units => formatPrincipalUnits(units, principal.decimals),
    collateralNumber,
  }
}

/** `fixtureFormat` in the Balance unit the wallet menu chose (stored in this browser). */
export function useFixtureFormat(): LoanFormat {
  return fixtureFormat(useAssetDenomination().denomination)
}

/** Propose's "You lock" for the fixture's pair, in the Balance unit the wallet menu chose. */
export function useFixtureCollateralInput(): CollateralInput {
  const { denomination } = useAssetDenomination()
  return collateralInput(denomination, FIXTURE_PAIR.collateral, NETWORK_CONFIG.policyAssetSatsUnit)
}

/**
 * The proposal Review shows: the canvas's loan of 5,000 USDt for 90 days against 0.085 L-BTC, at
 * 7 %. Its repayment is the wasm's for that APR and term (`minRepayment`), 5,086.30136987 USDt, as
 * Propose shows it; `fixtures.test.ts` holds the two to each other.
 */
export const FIXTURE_REVIEW = {
  terms: {
    principalAmount: 500_000_000_000n,
    collateralAmount: 8_500_000n,
    repaymentAmount: 508_630_136_987n,
    loanExpirationTime: 2_843_862,
  },
  figures: { termBlocks: 129_600, aprBps: 700n },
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

/**
 * A row of Proposals, as the page writes it but for its collateral (base units), with its verdict
 * and the fixture it reviews in.
 */
interface FixtureProposal {
  keyText: string
  received: string
  principal: string
  collateral: bigint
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
      collateral: 8_500_000n,
      perCollateral: '58,823.53 USDt',
      apr: '7 %',
      term: '90 days',
      verdict: { kind: 'within' },
      review: '/dev/lend/review',
    },
    {
      keyText: 'lk1g59t70nxe7f9ypejrwh3txsdps3v2njh94c0t0739nqjnv6mjmu2wxdefx',
      received: '2 h ago',
      principal: '12,000 USDt',
      collateral: 25_000_000n,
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
      collateral: 50_000_000n,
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

/**
 * A loan of the book as the page writes it but for its collateral: what it still holds and what
 * installments released, in base units. With the filters it falls in besides All.
 */
interface FixtureLoan {
  row: Omit<LoanRowView, 'collateral'>
  collateral: { left: bigint; released: bigint }
  filters: Exclude<LoanFilter, 'all'>[]
}

const LOANS_TIP = 2_714_212
const DAY = BLOCKS_PER_DAY

/** A row's status pill, with its expiry `blocksLeft` after the tip on hover. */
function fixtureStatus(tone: PillView['tone'], text: string, blocksLeft: number) {
  return { tone, text, title: `Expires at block ${formatHeight(LOANS_TIP + blocksLeft)}` }
}

/**
 * The loan book as the canvas draws it: the book's figures with what is ready to claim, the
 * filters' counts and the five loans that need attention, the most urgent first.
 */
export const FIXTURE_LOANS = {
  syncedHeight: LOANS_TIP,
  tipHeight: LOANS_TIP,
  summary: {
    ...FIXTURE_PROPOSALS.summary,
    claimable: 2_432_055_000_000n,
  } satisfies BookSummary,
  counts: { attention: 5, active: 12, closed: 2, all: 14 } satisfies Record<LoanFilter, number>,
  loans: [
    {
      row: {
        id: 'loan-overdue',
        borrower: { keyText: 'lk1e7r5sskpa0r28h70cx0qd63tc2yguggqqdd22j5vdtvcnph62fsy4dsnae' },
        lent: { value: '3,000 USDt', under: 'repay 3,019.73' },
        repaid: { value: '1,000 USDt', under: 'owes 2,019.73' },
        claimable: null,
        status: fixtureStatus('warning', 'Overdue by 2 days', -2 * DAY),
        action: { kind: 'open', action: 'liquidate', label: 'Liquidate', variant: 'danger' },
        messages: 0,
        note: null,
      },
      collateral: { left: 4_013_068n, released: 1_986_932n },
      filters: ['attention', 'active'],
    },
    {
      row: {
        id: 'loan-repaid',
        borrower: { keyText: 'lk1zfyg2nq4ynkn75t77trspkep6hcquztv80akksaxhjzm9d4hf439nkqae2' },
        lent: { value: '20,000 USDt', under: 'repay 20,320.55' },
        repaid: { value: '20,320.55 USDt', under: 'repaid in full' },
        claimable: { amount: '20,320.55 USDt', unknown: false },
        status: fixtureStatus('neutral', 'Repaid', 20 * DAY),
        action: {
          kind: 'open',
          action: 'claimRepayment',
          label: 'Claim 20,320.55 USDt',
          variant: 'primary',
        },
        messages: 0,
        note: null,
      },
      collateral: { left: 0n, released: 36_000_000n },
      filters: ['attention', 'closed'],
    },
    {
      row: {
        id: 'loan-claimable',
        borrower: { keyText: 'lk1kgj585nt9fn72r9ez0ksa6frzl4dgg6x2mhfr6jfa2al573j7ef8cul80n' },
        lent: { value: '12,000 USDt', under: 'repay 12,384.66' },
        repaid: { value: '4,000 USDt', under: 'owes 8,384.66' },
        claimable: { amount: '4,000 USDt', unknown: false },
        status: fixtureStatus('neutral', 'Due in 61 days', 61 * DAY),
        action: {
          kind: 'open',
          action: 'claimInstallments',
          label: 'Claim 4,000 USDt',
          variant: 'primary',
        },
        messages: 0,
        note: null,
      },
      collateral: { left: 14_894_436n, released: 7_105_564n },
      filters: ['attention', 'active'],
    },
    {
      row: {
        id: 'loan-due-5',
        borrower: { keyText: 'lk1g0089tl4t9l3hykznh3lsj4tq7s53ajkk3k6ktuh4f2vh7j9626n3jpsmd' },
        lent: { value: '8,000 USDt', under: 'repay 8,092.06' },
        repaid: { value: '0 USDt', under: 'owes 8,092.06' },
        claimable: null,
        status: fixtureStatus('warning', 'Due in 5 days', 5 * DAY),
        action: null,
        messages: 2,
        note: null,
      },
      collateral: { left: 14_000_000n, released: 0n },
      filters: ['attention', 'active'],
    },
    {
      row: {
        id: 'loan-due-6',
        borrower: { keyText: 'lk17sj9npv2utwtz7w2rg85t7vz6akcyd0hqke368hznxj4jkg66haf2p0gqh' },
        lent: { value: '6,000 USDt', under: 'repay 6,051.79' },
        repaid: { value: '0 USDt', under: 'owes 6,051.79' },
        claimable: null,
        status: fixtureStatus('warning', 'Due in 6 days', 6 * DAY),
        action: null,
        messages: 1,
        note: null,
      },
      collateral: { left: 10_500_000n, released: 0n },
      filters: ['attention', 'active'],
    },
  ] satisfies FixtureLoan[],
}
