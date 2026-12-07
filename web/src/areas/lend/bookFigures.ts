// The lender's book as the figures row of Proposals and the loan book shows it (`BookFigures`):
// four figures, and a fifth on the loan book. Pure, so tests import it.
import { GROUP_LOCALE } from '@/utils/decimalText'
import { MISSING_FIGURE } from '@/utils/format'

import type { AmountFormat } from '../amountFormat'
import type { FigureView } from '../viewTypes'
import type { BookSummary } from './bookSummary'

/**
 * The figures of `summary`: the active loans, what they lent out, the collateral they hold ("at
 * most" while a loan's is not known yet), and how many are due within 7 days and overdue (a dash
 * while the tip is unknown, 0). The loan book (`'loans'`) adds what is ready to claim.
 */
export function bookFigures(
  summary: BookSummary,
  page: 'proposals' | 'loans',
  tipHeight: number,
  fmt: AmountFormat,
): FigureView[] {
  const held = fmt.collateral(summary.collateralHeld)
  const figures: FigureView[] = [
    { label: 'active loans', value: summary.active.toLocaleString(GROUP_LOCALE) },
    { label: 'lent out', value: fmt.principal(summary.lent) },
    summary.collateralHeldExact
      ? { label: 'collateral held', value: held }
      : {
          label: 'collateral held',
          value: `at most ${held}`,
          title:
            'A loan is still being read, or the app is searching for the collateral it has left: ' +
            'until then it counts at its offer’s collateral.',
        },
    tipHeight > 0
      ? {
          label: 'due within 7 days, and overdue',
          value: `${summary.dueWithin7Days.toLocaleString(GROUP_LOCALE)} and ${summary.overdue.toLocaleString(GROUP_LOCALE)}`,
        }
      : {
          label: 'due within 7 days, and overdue',
          value: MISSING_FIGURE,
          title: 'The chain tip is not known yet',
        },
  ]
  if (page === 'loans') {
    figures.push({ label: 'ready to claim', value: fmt.principal(summary.claimable) })
  }
  return figures
}
