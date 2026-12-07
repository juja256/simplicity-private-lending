// The landing page's words (spec 6.1), in the canvas's copy: what each section says, kept apart
// from how it is drawn so the copy rules (5.5) can be checked. The example loan is an
// illustration, not the wallet's data.
import type { NetworkName } from '@/constants/env'
import { ExternalLink } from '@/constants/links'
import { RoutePath } from '@/constants/routes'

/** The sections the header's anchors jump to. */
export const SECTION_IDS = { hidden: 'hidden', how: 'how', lenders: 'lenders' } as const

/** The titles of the two sections that have one; If you borrow / If you lend has none. */
export const SECTION_TITLES = {
  hidden: "Exactly what is hidden, and what isn't.",
  how: 'How a loan runs',
} as const

/** The header's anchors: three sections of this page, then the docs. */
export const ANCHORS: { label: string; href: string }[] = [
  { label: "What's hidden", href: `#${SECTION_IDS.hidden}` },
  { label: 'How it works', href: `#${SECTION_IDS.how}` },
  { label: 'Lenders', href: `#${SECTION_IDS.lenders}` },
  { label: 'Docs', href: ExternalLink.Docs },
]

/**
 * What the header's tag and the footer say of the network the app runs on (`VITE_NETWORK`). The
 * canvas's "Liquid testnet demo" would be false on regtest or on Liquid, and only testnet has a
 * faucet to link to.
 */
export function landingNetwork(network: NetworkName): {
  tag: string
  footer: string
  testAssets: boolean
} {
  switch (network) {
    case 'liquidtestnet':
      return {
        tag: 'Liquid testnet demo',
        footer:
          'A demo on Liquid testnet, built with SimplicityHL contracts. Use test wallets and test assets.',
        testAssets: true,
      }
    case 'regtest':
      return {
        tag: 'Regtest demo',
        footer:
          'A demo on a local regtest network, built with SimplicityHL contracts. Use test wallets and test assets.',
        testAssets: false,
      }
    case 'liquid':
      return {
        tag: 'Liquid',
        footer: 'Confidential loans on Liquid, built with SimplicityHL contracts.',
        testAssets: false,
      }
  }
}

export const HERO: { headline: string; subline: string } = {
  headline: 'Borrow from an institution. Keep the numbers to yourselves.',
  subline:
    "Your loan's amounts, assets, rate and term are hidden on Liquid. Only you and your lender can open them, in your own browsers.",
}

/**
 * The one loan the hero shows twice: as everyone else sees it and as its two parties do. The
 * `figures` are drawn large behind the two views; they are the principal's and the collateral's
 * values among the `rows`.
 */
export const EXAMPLE_LOAN: {
  lender: string
  figures: [string, string]
  rows: { label: string; value: string }[]
  status: string
} = {
  lender: 'Acme Capital',
  figures: ['5,000 USDt', '0.085 L-BTC'],
  rows: [
    { label: 'Collateral', value: '0.085 L-BTC' },
    { label: 'Principal', value: '5,000 USDt' },
    { label: 'Repayment', value: '5,086.30 USDt' },
    { label: 'Rate', value: '7.0 % APR' },
    { label: 'Term ends', value: '2 March 2027' },
  ],
  status: 'Active; created at block 2,714,006',
}

/**
 * A column of "Exactly what is hidden, and what isn't": what only the two parties read, what
 * everyone reads, and the one thing not promised.
 */
export type HiddenGroup =
  | { kind: 'private' | 'public'; tag: string; items: string[] }
  | { kind: 'not-promised'; tag: string; text: string }

export const HIDDEN_GROUPS: HiddenGroup[] = [
  {
    kind: 'private',
    tag: 'Only you and your lender',
    items: [
      'Collateral, principal and repayment, their assets and amounts',
      'The rate, which follows from them',
      "Installments, what's still owed, collateral released",
      'The term, until a liquidation',
      'Your private messages',
    ],
  },
  {
    kind: 'public',
    tag: 'Everyone',
    items: [
      'That a private loan exists, and when it was created',
      'Each of its later transactions',
      "Lenders' names, keys and published terms",
    ],
  },
  {
    kind: 'not-promised',
    tag: 'Not promised',
    text: 'Anonymity. Anyone can see that loans exist and follow their transactions on-chain. What they cannot read is the terms.',
  },
]

/** How a loan runs: four steps, in order. */
export const LOAN_STEPS: { title: string; text: string }[] = [
  {
    title: 'The borrower proposes',
    text: "They lock collateral with a proposal addressed to one lender's key. Until it's accepted, they can cancel and take it back.",
  },
  {
    title: 'The lender accepts',
    text: 'The lender opens the proposal, checks it against their terms, and lends the principal. Nothing is accepted automatically.',
  },
  {
    title: 'The borrower repays',
    text: 'In installments or all at once. Each installment gives back its share of the collateral.',
  },
  {
    title: 'Or the lender liquidates',
    text: 'If the loan is still unpaid after its term, the lender takes the collateral it still holds.',
  },
]

/**
 * If you borrow / If you lend, each with its area's entrance. The same two entrances open the
 * hero: Borrow is the primary one.
 */
export const ROLES: {
  title: string
  text: string
  action: { label: string; to: RoutePath; primary: boolean }
}[] = [
  {
    title: 'If you borrow',
    text: 'Pick a lender from the directory and propose a loan within their published terms. Until they accept, you can cancel and take your collateral back. Repay in installments and get collateral back as you pay.',
    action: { label: 'Borrow', to: RoutePath.Borrow, primary: true },
  },
  {
    title: 'If you lend',
    text: 'Publish your terms once and review every proposal yourself; nothing is accepted automatically. Your book stays private: competitors see no amounts, assets or rates. Share your key or your link with clients: a lookalike can copy your name, not your key.',
    action: { label: 'Open the lender console', to: RoutePath.Lend, primary: false },
  },
]
