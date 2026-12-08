// Review's "Against your terms": each of the lender's four terms beside the proposal's figure,
// marked where the proposal breaks it, under a pill that sums them up. The verdict is
// `checkAgainstTerms`'s; this only lays it out. Pure, so tests import it.
import type { AmountFormat } from '@/areas/amountFormat'
import type { PillView } from '@/areas/viewTypes'
import {
  BLOCKS_PER_DAY,
  formatAprBps,
  maxPrincipalPerCollateralToDisplay,
  type PairTermsInput,
  type TermBreachName,
  type TermsPair,
} from '@/privateLending/lenderTerms'
import {
  formatPerCollateralRate,
  formatPrincipalPerCollateral,
  formatPrincipalUnits,
  GROUP_LOCALE,
} from '@/utils/decimalText'
import { formatDays, MISSING_FIGURE } from '@/utils/format'

/** The proposal's side of each row. */
export interface ProposalTermFigures {
  principal: bigint
  /**
   * The collateral, in base units, that the row divides the principal by for the principal per
   * whole collateral coin, exactly and rounded up (`formatPrincipalPerCollateral`); null when the
   * rate is not known (the wasm gives none).
   */
  collateral: bigint | null
  /** Null when the wasm gives none. */
  aprBps: bigint | null
  termBlocks: number
}

export interface TermRow {
  label: string
  /** The proposal's figure. */
  value: string
  /** The lender's term, such as `"at least 6 %"`; `"none"` for a pair the lender does not lend. */
  yours: string
  within: boolean
}

/** A verdict as `checkAgainstTerms` gives it; only the breaches are read. */
export type CheckedVerdict =
  | { kind: 'within' }
  | { kind: 'outside'; breaches: readonly TermBreachName[] }
  | { kind: 'unknown'; reason: 'no-terms' | 'unverified' }

/** The breaches that break each row's term; `UnsupportedPair` breaks them all. */
const ROW_BREACHES: Record<
  'principal' | 'perCollateral' | 'apr' | 'term',
  readonly TermBreachName[]
> = {
  principal: ['PrincipalBelowRange', 'PrincipalAboveRange'],
  perCollateral: ['CollateralBelowMinimum'],
  apr: ['AprBelowMinimum'],
  term: ['TermBelowRange', 'TermAboveRange'],
}

const NO_TERM = 'none'

/** `low to high`, or one figure when they are equal. */
function range(low: string, high: string): string {
  return low === high ? low : `${low} to ${high}`
}

/** The lender's side of each row, from its pair; `"none"` for a pair it does not lend. */
function yoursOf(ownPair: PairTermsInput | undefined, pair: TermsPair) {
  if (ownPair === undefined) {
    return { principal: NO_TERM, perCollateral: NO_TERM, apr: NO_TERM, term: NO_TERM }
  }
  const coins = (units: string) => formatPrincipalUnits(BigInt(units), pair.principal.decimals)
  const rate = maxPrincipalPerCollateralToDisplay(
    BigInt(ownPair.max_principal_per_collateral),
    pair.principal.decimals,
    pair.collateral.decimals,
  )
  const { min_term_days: minDays, max_term_days: maxDays } = ownPair
  return {
    principal: range(coins(ownPair.min_principal), coins(ownPair.max_principal)),
    perCollateral: `up to ${formatPerCollateralRate(rate)}`,
    apr: `at least ${formatAprBps(ownPair.min_apr_bps)}`,
    term:
      minDays === maxDays
        ? formatDays(maxDays)
        : `${minDays.toLocaleString(GROUP_LOCALE)} to ${formatDays(maxDays)}`,
  }
}

/**
 * The proposal against the lender's terms, one row per term (principal, principal per collateral
 * coin, APR, term) with the pill above them. `ownPair` is the lender's verified terms for the
 * configured pair, if it has them. A lender with no terms, or terms that do not verify, gets no
 * rows: nothing to compare with.
 */
export function termRows(
  verdict: CheckedVerdict,
  ownPair: PairTermsInput | undefined,
  proposal: ProposalTermFigures,
  pair: TermsPair,
  fmt: AmountFormat,
): { pill: PillView; rows: TermRow[] } {
  if (verdict.kind === 'unknown') {
    const text = verdict.reason === 'no-terms' ? 'No terms published' : 'Your terms do not verify'
    return { pill: { tone: 'warning', text }, rows: [] }
  }
  const breaches = verdict.kind === 'outside' ? verdict.breaches : []
  const unsupported = breaches.includes('UnsupportedPair')
  const within = (row: keyof typeof ROW_BREACHES) =>
    !unsupported && !ROW_BREACHES[row].some(breach => breaches.includes(breach))
  const yours = yoursOf(ownPair, pair)
  const rows: TermRow[] = [
    {
      label: 'Principal',
      value: fmt.principal(proposal.principal),
      yours: yours.principal,
      within: within('principal'),
    },
    {
      label: `Principal per ${pair.collateral.symbol}`,
      value:
        proposal.collateral === null
          ? MISSING_FIGURE
          : `${formatPrincipalPerCollateral(
              proposal.principal,
              proposal.collateral,
              pair.principal.decimals,
              pair.collateral.decimals,
            )} ${pair.principal.symbol}`,
      yours: yours.perCollateral,
      within: within('perCollateral'),
    },
    {
      label: 'APR',
      value: proposal.aprBps === null ? MISSING_FIGURE : formatAprBps(Number(proposal.aprBps)),
      yours: yours.apr,
      within: within('apr'),
    },
    {
      label: 'Term',
      value: formatDays(proposal.termBlocks / BLOCKS_PER_DAY),
      yours: yours.term,
      within: within('term'),
    },
  ]
  const outside = rows.filter(row => !row.within).length
  const pill: PillView = unsupported
    ? { tone: 'warning', text: 'A pair you do not lend' }
    : outside === 0
      ? { tone: 'good', text: 'Within all four' }
      : { tone: 'warning', text: `Outside ${outside} of ${rows.length}` }
  return { pill, rows }
}

/**
 * The pill while there is no verdict yet, in the words of the proposals' badges: the check
 * `failed` (the lender's terms, or the app's loan rules, could not be loaded), or the creation is
 * `pending` (`unconfirmed`, or esplora `failed`), or the check is still loading.
 */
export function uncheckedPill(
  failed: boolean,
  pending: 'unconfirmed' | 'failed' | undefined,
): PillView {
  if (failed) return { tone: 'neutral', text: 'Not checked' }
  if (pending === 'unconfirmed') return { tone: 'neutral', text: 'Not confirmed yet' }
  if (pending === 'failed') return { tone: 'neutral', text: 'Could not read the chain' }
  return { tone: 'neutral', text: 'Checking…' }
}
