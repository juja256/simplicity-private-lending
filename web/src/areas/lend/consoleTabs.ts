// The lender console's sections, as its top bar shows them (spec 6.2). Pure, so tests import it.
import { RoutePath } from '@/constants/routes'

export interface ConsoleTab {
  to: RoutePath
  label: string
  /** Shown as a badge: the proposals that wait, only when some do. */
  count?: number
}

/**
 * The console's three tabs. `waiting` is the count Proposals' title gives
 * (`bookSummary(…).waiting`), or undefined while the scan has not answered: then, as with none
 * waiting, Proposals carries no count.
 */
export function consoleTabs(waiting: number | undefined): ConsoleTab[] {
  return [
    {
      to: RoutePath.LendProposals,
      label: 'Proposals',
      count: waiting !== undefined && waiting > 0 ? waiting : undefined,
    },
    { to: RoutePath.LendLoans, label: 'Loan book' },
    { to: RoutePath.LendProfile, label: 'Profile and terms' },
  ]
}
