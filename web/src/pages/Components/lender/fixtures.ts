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
