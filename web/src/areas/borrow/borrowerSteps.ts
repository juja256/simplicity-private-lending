// The borrower's three steps, as its top bar shows them (spec 6.3): tabs from 1024 px, and below
// it one link to the other end of the flow. Pure, so tests import it.
import { RoutePath } from '@/constants/routes'

/** Choose a lender (0), Propose (1) or My loans (2), Repay included. */
export type BorrowerStep = 0 | 1 | 2

/** Where the steps that are links lead: the app's routes, or the fixtures' dev paths. */
export interface BorrowerPaths {
  choose: string
  loans: string
}

/** A step as a tab: `to` is null for Propose, which needs a lender and so is never a link. */
export interface BorrowerTab {
  label: string
  to: string | null
  current: boolean
}

const APP_PATHS: BorrowerPaths = { choose: RoutePath.Borrow, loans: RoutePath.BorrowLoans }

/**
 * The step `pathname` is on: My loans for `/borrow/loans` and its pages (Repay), Propose for any
 * other `/borrow/<x>` (`/borrow/:lenderKey`), and Choose a lender otherwise.
 */
export function borrowerStep(pathname: string): BorrowerStep {
  const loans = RoutePath.BorrowLoans
  if (pathname === loans || pathname.startsWith(`${loans}/`)) return 2
  const area = `${RoutePath.Borrow}/`
  if (pathname.startsWith(area) && pathname.length > area.length) return 1
  return 0
}

/** The three steps, the current one marked. My loans stays a link on Repay, back to the list. */
export function borrowerTabs(step: BorrowerStep, paths: BorrowerPaths = APP_PATHS): BorrowerTab[] {
  return [
    { label: 'Choose a lender', to: paths.choose, current: step === 0 },
    { label: 'Propose', to: null, current: step === 1 },
    { label: 'My loans', to: paths.loans, current: step === 2 },
  ]
}

/** The phone bar's one link: My loans while choosing or proposing, New loan from My loans. */
export function phoneSwitch(
  step: BorrowerStep,
  paths: BorrowerPaths = APP_PATHS,
): { label: string; to: string } {
  return step === 2
    ? { label: 'New loan', to: paths.choose }
    : { label: 'My loans', to: paths.loans }
}
