// The borrower's proposal form as state: where it opens, how its collateral follows the principal,
// and the proposal it makes once every field is within the lender's terms, or within the app-wide
// limits for a key with no published terms (`pair` null); with what each field hints and the
// words the borrower app writes amounts, dates and ages in. The collateral is typed in the Balance
// unit the wallet menu chose (`CollateralInput`), and every collateral figure is written in it
// (`AmountFormat`); switching the unit never changes the amount typed (`switchCollateralUnit`).
// This module is pure (no React, no `import.meta.env`), so tests import it.
import type { AmountFormat } from '@/areas/amountFormat'
import type { CollateralInput } from '@/areas/collateralInput'
import type { PairAsset } from '@/constants/resolve-network-config'
import {
  BLOCKS_PER_DAY,
  formatAprBps,
  MAX_TERM_DAYS,
  type PairTermsInput,
  PERCENT_DECIMALS,
  TERM_DAYS_ERROR,
  type TermsPair,
  unitsFromDecimal,
  unitsToDecimal,
} from '@/privateLending/lenderTerms'
import { messageError, messageToSend } from '@/privateLending/messages'
import {
  field,
  parseAprBps,
  parseWholeDays,
  type ProposalForm,
  type ProposalFormErrors,
  proposalFormErrors,
  range,
  repaymentAt,
} from '@/privateLending/proposalCheck'
import type { PrivateLendingWasm } from '@/privateLending/wasm'
import { formatPrincipalUnits } from '@/utils/decimalText'

type FormWasm = Pick<PrivateLendingWasm, 'checkOfferBounds' | 'minCollateral' | 'minRepayment'>

/**
 * The creation builder's limit (`flows/creation.ts`): the interest is at most 0xffff basis points
 * of the principal.
 */
const MAX_INTEREST_BPS = 0xffffn

export interface ProposalFormState {
  form: ProposalForm
  /**
   * The collateral the borrower typed last: the collateral never goes below it when the principal
   * or the term changes. Null until the borrower types one, while the form follows the least.
   */
  typedCollateral: string | null
  /**
   * The unit the field shows and reads its text in, and that the collateral typed is an amount in
   * (`switchCollateralUnit` keeps no other).
   */
  collateralInput: CollateralInput
}

/** The least collateral the pair takes for `principal`; undefined above `u64::MAX`. */
function leastCollateral(
  wasm: Pick<PrivateLendingWasm, 'minCollateral'>,
  pair: PairTermsInput,
  principal: bigint,
): bigint | undefined {
  try {
    return wasm.minCollateral(principal, BigInt(pair.max_principal_per_collateral))
  } catch {
    return undefined
  }
}

/** Base units of a typed amount, or undefined when it is not one. */
function parsedUnits(text: string, decimals: number): bigint | undefined {
  try {
    return unitsFromDecimal(text, decimals)
  } catch {
    return undefined
  }
}

/** Base units of a collateral typed in `input`'s unit, or undefined when it is not one. */
function parsedCollateral(input: CollateralInput, text: string): bigint | undefined {
  try {
    return input.parse(text)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return undefined
  }
}

/**
 * The form at the lender's minimums: the least principal, the shortest term, the least collateral
 * for that principal, in `input`'s unit, and the lowest APR. Without terms (`pair` null), every
 * field opens empty.
 */
export function openProposalForm(
  wasm: Pick<PrivateLendingWasm, 'minCollateral'>,
  pair: PairTermsInput | null,
  pairInfo: TermsPair,
  input: CollateralInput,
): ProposalFormState {
  if (pair === null) {
    return {
      form: { principal: '', days: '', collateral: '', aprPercent: '' },
      typedCollateral: null,
      collateralInput: input,
    }
  }
  const principal = BigInt(pair.min_principal)
  const collateral = leastCollateral(wasm, pair, principal)
  return {
    form: {
      principal: unitsToDecimal(principal, pairInfo.principal.decimals),
      days: String(pair.min_term_days),
      collateral: collateral === undefined ? '' : input.text(collateral),
      aprPercent: unitsToDecimal(BigInt(pair.min_apr_bps), PERCENT_DECIMALS),
    },
    typedCollateral: null,
    collateralInput: input,
  }
}

/**
 * The form with its collateral in `to`'s unit: the borrower switched the Balance unit. The amount
 * typed never changes: the field's text and the collateral typed last are written again in the
 * new unit, for the same base units. A text that is no amount in the old unit (empty, or not yet
 * a number) has no amount to keep. The field's stays as typed, and the new unit reads it and shows
 * beside it: when that unit reads it as an amount, it is what the borrower typed, so the
 * collateral never drops below it. A collateral typed last that the old unit refused, and the
 * field no longer shows, is dropped, as no floor: the new unit would otherwise read it and write
 * it into the field later. The state itself while the unit is the same.
 */
export function switchCollateralUnit(
  state: ProposalFormState,
  to: CollateralInput,
): ProposalFormState {
  const from = state.collateralInput
  if (from.denomination === to.denomination) return state
  const units = (text: string | null) => (text === null ? undefined : parsedCollateral(from, text))
  const shown = units(state.form.collateral)
  const typed = units(state.typedCollateral)
  // The field's text that the old unit refused and the new one reads: what the borrower typed.
  const keptTyped =
    shown === undefined && parsedCollateral(to, state.form.collateral) !== undefined
      ? state.form.collateral
      : null
  return {
    form: {
      ...state.form,
      collateral: shown === undefined ? state.form.collateral : to.text(shown),
    },
    typedCollateral: typed === undefined ? keptTyped : to.text(typed),
    collateralInput: to,
  }
}

/**
 * The collateral for the principal typed: what the borrower typed when it is at least the least
 * collateral for that principal, and the least otherwise. While the principal is not an amount,
 * or its least collateral cannot exist, the collateral stays as it is.
 */
function followingCollateral(
  wasm: Pick<PrivateLendingWasm, 'minCollateral'>,
  pair: PairTermsInput,
  pairInfo: TermsPair,
  state: ProposalFormState,
  principalText: string,
): string {
  const principal = parsedUnits(principalText, pairInfo.principal.decimals)
  if (principal === undefined) return state.form.collateral
  const least = leastCollateral(wasm, pair, principal)
  if (least === undefined) return state.form.collateral
  const input = state.collateralInput
  if (state.typedCollateral !== null) {
    const typed = parsedCollateral(input, state.typedCollateral)
    if (typed !== undefined && typed >= least) return state.typedCollateral
  }
  return input.text(least)
}

/**
 * The form after the borrower typed `value` into `field`. When the principal or the term
 * changes, the collateral rises to the least for the principal, but never drops below what the
 * borrower typed into it. Without terms (`pair` null) there is no least: only the field changes.
 */
export function editProposalForm(
  wasm: Pick<PrivateLendingWasm, 'minCollateral'>,
  pair: PairTermsInput | null,
  pairInfo: TermsPair,
  state: ProposalFormState,
  field: keyof ProposalForm,
  value: string,
): ProposalFormState {
  if (field === 'collateral') {
    return { ...state, form: { ...state.form, collateral: value }, typedCollateral: value }
  }
  const form = { ...state.form, [field]: value }
  if (field === 'aprPercent' || pair === null) return { ...state, form }
  return {
    ...state,
    form: { ...form, collateral: followingCollateral(wasm, pair, pairInfo, state, form.principal) },
  }
}

/** A proposal the form makes, in base units, days and basis points. */
export interface ProposalAmounts {
  principal: bigint
  collateral: bigint
  /** `repaymentAt` the APR over the days, rounded up. */
  repayment: bigint
  days: number
  aprBps: number
  /** The private message to the lender, exactly as typed; absent for none. */
  message?: string
}

/** The errors of the form's fields, and of its private message. */
export type ProposalErrors = ProposalFormErrors & { message?: string }

/** A field with nothing typed in it yet: empty, or spaces alone. */
function isBlank(text: string): boolean {
  return text.trim() === ''
}

/**
 * The error of each field of a form with no lender's terms to check against: the app-wide limits
 * alone, each field parsed by `proposalFormErrors`'s own parsers, with their messages, the
 * collateral in `input`'s unit. A principal must be above zero and the term a whole number of days
 * from 1 to `MAX_TERM_DAYS`; the collateral and the APR need only parse. Such a form opens empty,
 * so a field with nothing typed in it yet has no error: the form makes no proposal until each is
 * filled (`proposalOfForm`).
 */
function appWideFormErrors(
  form: ProposalForm,
  pairInfo: TermsPair,
  input: CollateralInput,
): ProposalFormErrors {
  const errors: ProposalFormErrors = {}
  const check = (name: keyof ProposalForm, parse: () => unknown) => {
    if (!isBlank(form[name])) field(errors, name, parse)
  }
  check('principal', () => {
    if (unitsFromDecimal(form.principal, pairInfo.principal.decimals) === 0n) {
      throw new RangeError('Enter an amount above zero.')
    }
  })
  check('days', () => {
    const days = parseWholeDays(form.days)
    if (days < 1 || days > MAX_TERM_DAYS) throw new RangeError(TERM_DAYS_ERROR)
  })
  check('collateral', () => input.parse(form.collateral))
  check('aprPercent', () => parseAprBps(form.aprPercent))
  return errors
}

/**
 * The proposal of the form, its collateral typed in its state's unit, with the private message
 * `messageText`; or the error of each field that the lender's `pair` refuses (`proposalFormErrors`,
 * naming the least collateral as `fmt` writes it), or, without terms (`pair` null), that the
 * app-wide limits refuse; or that the creation cannot carry: a repayment above `u64::MAX`, or an
 * interest above 655.35 % of the principal, both on the APR, an amount outside the bounds of
 * proportional release (`offerBoundsErrors`), and a message longer than the terms carry
 * (`messageError`). An empty or blank message is none. Without terms, a field left empty makes no
 * proposal and no error.
 */
export function proposalOfForm(
  wasm: FormWasm,
  pair: PairTermsInput | null,
  pairInfo: TermsPair,
  { form, collateralInput: input }: Pick<ProposalFormState, 'form' | 'collateralInput'>,
  fmt: AmountFormat,
  messageText?: string,
): { proposal: ProposalAmounts; errors: null } | { proposal: null; errors: ProposalErrors } {
  const message = messageToSend(messageText)
  const messageRefused = message === undefined ? null : messageError(message, 'creation')
  const errors: ProposalErrors = {
    ...(pair === null
      ? appWideFormErrors(form, pairInfo, input)
      : proposalFormErrors(wasm, pair, pairInfo, form, input, fmt)),
    ...(messageRefused === null ? {} : { message: messageRefused }),
  }
  if (Object.keys(errors).length > 0) return { proposal: null, errors }
  // Without terms, an empty field has no error: nothing to propose until each is filled.
  if (pair === null && Object.values(form).some(isBlank)) return { proposal: null, errors }

  const principal = unitsFromDecimal(form.principal, pairInfo.principal.decimals)
  const collateral = input.parse(form.collateral)
  const days = Number(form.days.trim())
  const aprBps = Number(unitsFromDecimal(form.aprPercent, PERCENT_DECIMALS))
  let repayment: bigint
  try {
    repayment = repaymentAt(wasm, principal, aprBps, days)
  } catch {
    // A `bad-input` error: the repayment is above `u64::MAX`.
    return { proposal: null, errors: { aprPercent: 'The repayment at this APR is too large.' } }
  }
  if (principal <= 0n || ((repayment - principal) * 10_000n) / principal > MAX_INTEREST_BPS) {
    return {
      proposal: null,
      errors: {
        aprPercent: 'The interest over this term cannot be above 655.35 % of the principal.',
      },
    }
  }
  // The bounds of proportional release, which the lender checks before accepting.
  const bounds = offerBoundsErrors(wasm, collateral, repayment)
  if (bounds !== null) return { proposal: null, errors: bounds }
  return {
    proposal: {
      principal,
      collateral,
      repayment,
      days,
      aprBps,
      ...(message === undefined ? {} : { message }),
    },
    errors: null,
  }
}

/**
 * The fields of a proposal of `collateral` and full repayment `repayment` (base units) outside
 * the bounds of proportional release, `1 ≤ C ≤ 2^44` and `1 ≤ R ≤ 2^50 − 2`, or null within them:
 * the lender refuses such an offer, since the release proof is sound only within them, and the
 * creation refuses to build it (`offerBoundsError`). The wasm's `checkOfferBounds` decides, and
 * says which field it is: an amount alone is out of bounds when the check fails with the other one
 * at 1, within the bounds. The app holds no copy of the limits.
 */
export function offerBoundsErrors(
  wasm: Pick<PrivateLendingWasm, 'checkOfferBounds'>,
  collateral: bigint,
  repayment: bigint,
): ProposalErrors | null {
  const within = (c: bigint, r: bigint) => {
    try {
      wasm.checkOfferBounds(c, r)
      return true
    } catch {
      return false
    }
  }
  if (within(collateral, repayment)) return null
  if (!within(collateral, 1n)) {
    return {
      collateral:
        collateral < 1n
          ? 'The collateral must be more than zero.'
          : 'The collateral is more than a lender can accept: ask for less.',
    }
  }
  if (!within(1n, repayment)) {
    return {
      aprPercent:
        repayment < 1n
          ? 'The repayment must be more than zero.'
          : 'The repayment is more than a lender can accept: lower the principal or the APR.',
    }
  }
  return { principal: 'A lender cannot accept these amounts.' }
}

/**
 * The wallet's confirmed coins of the collateral asset, which pay a proposal's collateral and fee:
 * what they hold, and the most collateral a proposal can lock from them (`creationMaxCollateral`,
 * the rule that keeps "Lock collateral and send" disabled above it), null with fewer coins than a
 * proposal spends.
 */
export interface WalletCollateral {
  holds: bigint
  canLock: bigint | null
}

/**
 * What "You lock" says when the collateral typed is more than `wallet` can lock: what the wallet
 * holds and the most it can lock, each as `fmt` writes it, in the unit the field takes. With too
 * few coins the rule gives no most, so it says only that the wallet holds less than the collateral
 * typed. Null within it, without the wallet's coins (`wallet` null), while the field's text is no
 * amount, or when the field has an error of its own, which it shows instead.
 */
export function walletCollateralError(
  { form, collateralInput: input }: Pick<ProposalFormState, 'form' | 'collateralInput'>,
  errors: ProposalErrors | null,
  wallet: WalletCollateral | null,
  fmt: Pick<AmountFormat, 'collateral'>,
): string | null {
  if (wallet === null || errors?.collateral !== undefined) return null
  const collateral = parsedCollateral(input, form.collateral)
  if (collateral === undefined) return null
  const holds = `Your wallet holds ${fmt.collateral(wallet.holds)} in confirmed coins`
  if (wallet.canLock === null) return collateral > wallet.holds ? `${holds}.` : null
  if (collateral <= wallet.canLock) return null
  if (wallet.canLock === 0n) {
    return `${holds}: a proposal needs all of it for its tokens and its fee.`
  }
  return (
    `${holds}. You can lock up to ${fmt.collateral(wallet.canLock)}: a proposal needs the rest ` +
    'for its tokens and its fee.'
  )
}

/** `low to high days`, grouped, such as `"1 to 3,650 days"`. */
function dayRange(low: number, high: number): string {
  const unit = high === 1 ? 'day' : 'days'
  return `${range(low.toLocaleString('en-US'), high.toLocaleString('en-US'))} ${unit}`
}

/**
 * What each field says under it while it has no error: the lender's limits from `pair`, the
 * collateral's least for the principal typed (`principalText`), as `fmt` writes it, in the unit
 * the field takes, or none while there is no principal or no least that can exist. Without terms
 * (`pair` null), only the term's app-wide limit.
 */
export function proposalHints(
  wasm: Pick<PrivateLendingWasm, 'minCollateral'>,
  pair: PairTermsInput | null,
  pairInfo: TermsPair,
  principalText: string,
  fmt: AmountFormat,
): Record<keyof ProposalForm, string | null> {
  if (pair === null) {
    return {
      principal: null,
      days: dayRange(1, MAX_TERM_DAYS),
      collateral: null,
      aprPercent: null,
    }
  }
  const { principal: principalAsset } = pairInfo
  const principal = parsedUnits(principalText, principalAsset.decimals)
  const least = principal === undefined ? undefined : leastCollateral(wasm, pair, principal)
  const low = formatPrincipalUnits(BigInt(pair.min_principal), principalAsset.decimals)
  const high = formatPrincipalUnits(BigInt(pair.max_principal), principalAsset.decimals)
  return {
    principal: `${range(low, high)} ${principalAsset.symbol}`,
    days: dayRange(pair.min_term_days, pair.max_term_days),
    collateral: least === undefined ? null : `At least ${fmt.collateral(least)} for this amount`,
    aprPercent: `At least ${formatAprBps(pair.min_apr_bps)}`,
  }
}

/**
 * The figures of the summary's sentences: the full repayment and the interest, each with its
 * symbol, as the one rule writes amounts (`formatPrincipalUnits`), and the collateral as `fmt`
 * writes it, in the unit the wallet menu chose.
 */
export function summaryFigures(
  proposal: ProposalAmounts,
  pairInfo: TermsPair,
  fmt: AmountFormat,
): { repayment: string; interest: string; collateral: string } {
  const { principal } = pairInfo
  const coins = (units: bigint) =>
    `${formatPrincipalUnits(units, principal.decimals)} ${principal.symbol}`
  return {
    repayment: coins(proposal.repayment),
    interest: coins(proposal.repayment - proposal.principal),
    collateral: fmt.collateral(proposal.collateral),
  }
}

/**
 * The APR the proposal's amounts make, when it reads otherwise than the APR typed: the interest
 * rounds up to the principal's smallest unit (`step`), so the amounts can make a higher rate, and
 * every screen after sending shows that one. It is counted as the borrower's cards and the
 * lender's Proposals and Review count it, `aprBps` over the term's blocks, rounded down, and both
 * are written by `formatAprBps`. `warning`: it is at least 1.5 times the APR typed. Null when the
 * two read the same, or the rate cannot be counted.
 */
export function roundedUpApr(
  wasm: Pick<PrivateLendingWasm, 'aprBps'>,
  proposal: Pick<ProposalAmounts, 'principal' | 'repayment' | 'days' | 'aprBps'>,
  fmt: Pick<AmountFormat, 'principal'>,
): { apr: string; step: string; warning: boolean } | null {
  let made: bigint
  try {
    made = wasm.aprBps(proposal.principal, proposal.repayment, proposal.days * BLOCKS_PER_DAY)
  } catch {
    // A `bad-input` error of a display rule: the summary leaves the rate out.
    return null
  }
  const apr = formatAprBps(Number(made))
  if (apr === formatAprBps(proposal.aprBps)) return null
  return { apr, step: fmt.principal(1n), warning: 2n * made >= 3n * BigInt(proposal.aprBps) }
}

/**
 * The principal and the collateral as What everyone else sees blurs them, each with its unit: the
 * proposal's, the collateral as `fmt` writes it; or while the form makes none, the figures as
 * typed ("—" for an empty field), the collateral with the unit its field takes.
 */
export function outsiderFigures(
  proposal: Pick<ProposalAmounts, 'principal' | 'collateral'> | null,
  {
    form,
    collateralInput: input,
  }: {
    form: Pick<ProposalForm, 'principal' | 'collateral'>
    collateralInput: Pick<CollateralInput, 'unit'>
  },
  pairInfo: TermsPair,
  fmt: AmountFormat,
): { principal: string; collateral: string } {
  const { principal } = pairInfo
  if (proposal === null) {
    const typed = (text: string, unit: string) => `${isBlank(text) ? '—' : text.trim()} ${unit}`
    return {
      principal: typed(form.principal, principal.symbol),
      collateral: typed(form.collateral, input.unit),
    }
  }
  return {
    principal: `${formatPrincipalUnits(proposal.principal, principal.decimals)} ${principal.symbol}`,
    collateral: fmt.collateral(proposal.collateral),
  }
}

/**
 * What a loan pays the borrower and what the borrower repays, as its buttons name them, each as
 * `formatPrincipalUnits` writes it ("Receive 20,000 TEST", "Repay 3,021.40 TEST").
 */
export function loanAmounts(
  principal: bigint,
  repayment: bigint,
  asset: Pick<PairAsset, 'decimals' | 'symbol'>,
): { receive: string; repay: string } {
  return {
    receive: `${formatPrincipalUnits(principal, asset.decimals)} ${asset.symbol}`,
    repay: `${formatPrincipalUnits(repayment, asset.decimals)} ${asset.symbol}`,
  }
}

/** About when a block `blocksAhead` of the tip comes, at Liquid's minute a block. */
export function dateAfterBlocks(now: Date, blocksAhead: number): Date {
  return new Date(now.getTime() + blocksAhead * 60_000)
}

/** A date as the borrower app writes it, such as `"10 February 2027"`. */
export function formatDay(date: Date, timeZone?: string): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  })
}

const AGE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86_400],
  ['month', 30 * 86_400],
  ['week', 7 * 86_400],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
]

/**
 * How long ago a time in Unix seconds was, such as `"3 hours ago"` or `"yesterday"`; `"just now"`
 * under a minute, and for a time ahead of `nowMs` (a clock that runs behind the indexer's).
 */
export function timeAgo(unixSeconds: number, nowMs: number): string {
  const seconds = Math.floor(nowMs / 1000) - unixSeconds
  const unit = AGE_UNITS.find(([, length]) => seconds >= length)
  if (unit === undefined) return 'just now'
  const [name, length] = unit
  return new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' }).format(
    -Math.floor(seconds / length),
    name,
  )
}
