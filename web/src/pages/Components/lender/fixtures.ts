// The canvas's values for the lender console's fixtures (`/dev/lend/:screen`). Display strings
// only: they need not match the configured assets.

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

/** The proposal Review shows: the canvas's loan of 5,000 USDt for 90 days against 0.085 L-BTC. */
export const FIXTURE_REVIEW = {
  /** USDt and L-BTC both count 8 decimals. */
  decimals: 8,
  principalSymbol: 'USDt',
  collateralSymbol: 'L-BTC',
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
