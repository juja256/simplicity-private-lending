// A proposal against the lender's own terms, as the Proposals table's badges say it. The verdict is
// `checkAgainstTerms`'s; this only words it. Pure, so tests import it.
import type { TermsVerdict } from '@/privateLending/proposalCheck'

import type { PillView } from '../viewTypes'
import { uncheckedPill } from './review/termRows'

/** A `breachLabel` as a badge starts it: `"term shorter than 30 days"` → `"Term shorter…"`. */
function sentence(label: string): string {
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/**
 * The badges of a proposal: "Within", one per term it breaks, or why it was not checked against
 * the terms ("No terms published", "Your terms do not verify"). Without a verdict, why there is
 * none yet: the check `failed` (the lender's terms, or the app's loan rules, could not be loaded),
 * or the creation is `pending` (esplora reports it unconfirmed, or could not be read); otherwise
 * `'loading'`, while the check waits for its first answers.
 */
export function termsBadges(
  verdict: TermsVerdict | undefined,
  failed: boolean,
  pending: 'unconfirmed' | 'failed' | undefined,
): PillView[] | 'loading' {
  if (verdict === undefined) {
    return failed || pending !== undefined ? [uncheckedPill(failed, pending)] : 'loading'
  }
  switch (verdict.kind) {
    case 'within':
      return [{ tone: 'good', text: 'Within' }]
    case 'unknown':
      return [
        {
          tone: 'warning',
          text: verdict.reason === 'no-terms' ? 'No terms published' : 'Your terms do not verify',
        },
      ]
    case 'outside':
      return verdict.labels.map(label => ({ tone: 'warning', text: sentence(label) }))
  }
}
