// The site's routes. The route decides the area: `/lend` is the lender console and `/borrow` the
// borrower app; nothing remembers a role.
export const RoutePath = {
  Landing: '/',
  Lend: '/lend',
  LendProposals: '/lend/proposals',
  /** One proposal, to review and accept: `lendReviewPath`. */
  LendReview: '/lend/proposals/:offerTxid',
  LendLoans: '/lend/loans',
  /** Redirects to the profile, which holds the terms. */
  LendTerms: '/lend/terms',
  LendProfile: '/lend/profile',
  Borrow: '/borrow',
  BorrowLender: '/borrow/:lenderKey',
  BorrowLoans: '/borrow/loans',
  /** One of the borrower's loans, to repay on its own page: `borrowRepayPath`. */
  BorrowRepay: '/borrow/loans/:offerTxid/repay',
} as const

export type RoutePath = (typeof RoutePath)[keyof typeof RoutePath]

/** The query that marks a proposal page as opened from the directory: path 1 of spec 5.4. */
const FROM_DIRECTORY = { name: 'from', value: 'directory' } as const

/**
 * The proposal page for the lender with this lending key, given as its `lk1` text. Only Choose a
 * lender's cards pass `fromDirectory`, which marks the page as path 1 (the key check against the
 * directory's key); a lender's link and a pasted key open it unmarked, as path 2 (spec 5.4).
 */
export function borrowLenderPath(keyText: string, options?: { fromDirectory?: boolean }): string {
  const path = `${RoutePath.Borrow}/${encodeURIComponent(keyText)}`
  return options?.fromDirectory ? `${path}?${FROM_DIRECTORY.name}=${FROM_DIRECTORY.value}` : path
}

/** Whether a proposal page's query carries the directory's marker (`borrowLenderPath`). */
export function isFromDirectory(params: URLSearchParams): boolean {
  return params.get(FROM_DIRECTORY.name) === FROM_DIRECTORY.value
}

/** The Repay page of the borrower's loan whose creation is `offerTxid`. */
export function borrowRepayPath(offerTxid: string): string {
  return `${RoutePath.BorrowLoans}/${encodeURIComponent(offerTxid)}/repay`
}

/** The Review page of the proposal whose creation is `offerTxid`. */
export function lendReviewPath(offerTxid: string): string {
  return `${RoutePath.LendProposals}/${encodeURIComponent(offerTxid)}`
}

/**
 * The link a lender gives its clients to propose to its key (Profile's "Copy link to propose to
 * you"): `origin` and the proposal page for `keyText`.
 */
export function proposeLink(origin: string, keyText: string): string {
  return origin + borrowLenderPath(keyText)
}
