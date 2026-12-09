import { describe, expect, it } from 'vitest'

import type { AmountFormat } from '@/areas/amountFormat'
import { collateralInput } from '@/areas/collateralInput'
import {
  BLOCKS_PER_DAY,
  type PairTermsInput,
  proposalExpiry,
  type TermsPair,
} from '@/privateLending/lenderTerms'
import {
  type ProposalForm,
  proposalFormErrors,
  proposalLimits,
  repaymentAt,
} from '@/privateLending/proposalCheck'
import { wasm } from '@/test/wasm'
import { formatCollateralUnits, formatPrincipalUnits } from '@/utils/format'

import {
  dateAfterBlocks,
  editProposalForm,
  formatDay,
  loanAmounts,
  offerBoundsErrors,
  openProposalForm,
  outsiderFigures,
  type ProposalFormState,
  proposalHints,
  proposalOfForm,
  roundedUpApr,
  summaryFigures,
  switchCollateralUnit,
  timeAgo,
  walletCollateralError,
} from './proposalForm'

const PAIR_INFO: TermsPair = {
  principal: { id: 'a0'.repeat(32), decimals: 8, symbol: 'TEST' },
  collateral: { id: 'b0'.repeat(32), decimals: 8, symbol: 'tL-BTC' },
}

/** At least 6 %, at most 50,000 TEST per tL-BTC, 30 to 180 days, 1,000 to 50,000 TEST. */
const PAIR: PairTermsInput = {
  principal_asset: PAIR_INFO.principal.id,
  collateral_asset: PAIR_INFO.collateral.id,
  min_apr_bps: 600,
  max_principal_per_collateral: '5000000000000',
  min_term_days: 30,
  max_term_days: 180,
  min_principal: '100000000000',
  max_principal: '5000000000000',
}

/** The "You lock" field in whole tL-BTC, the default, and in whole sats. */
const LBTC = collateralInput('lbtc', PAIR_INFO.collateral, 'tLsats')
const SATS = collateralInput('sats', PAIR_INFO.collateral, 'tLsats')

/** The borrower app's amounts in each unit, as `useAmountFormat` writes them. */
const FMT: AmountFormat = {
  principal: units => `${formatPrincipalUnits(units, 8)} TEST`,
  collateral: units => `${formatCollateralUnits(units, 8)} tL-BTC`,
}
const SATS_FMT: AmountFormat = {
  ...FMT,
  collateral: units => `${formatCollateralUnits(units, 0)} tLsats`,
}

/** A form typed with its collateral in `input`'s unit. */
const typedIn = (form: ProposalForm, input = LBTC) => ({ form, collateralInput: input })

const opened = (input = LBTC) => openProposalForm(wasm, PAIR, PAIR_INFO, input)
const edit = (state: ProposalFormState, field: keyof ProposalFormState['form'], value: string) =>
  editProposalForm(wasm, PAIR, PAIR_INFO, state, field, value)

const TOO_MUCH_COLLATERAL = 'The collateral is more than a lender can accept: ask for less.'
const TOO_MUCH_REPAYMENT =
  'The repayment is more than a lender can accept: lower the principal or the APR.'

describe('openProposalForm', () => {
  it("opens at the lender's minimums, the collateral the least for the least principal", () => {
    expect(opened()).toEqual({
      form: { principal: '1000', days: '30', collateral: '0.02', aprPercent: '6' },
      typedCollateral: null,
      collateralInput: LBTC,
    })
  })

  it('opens the collateral in whole sats when the borrower chose sats', () => {
    expect(opened(SATS)).toEqual({
      form: { principal: '1000', days: '30', collateral: '2000000', aprPercent: '6' },
      typedCollateral: null,
      collateralInput: SATS,
    })
  })

  it('opens on a proposal within the terms, at the least repayment', () => {
    const { form } = opened()
    expect(proposalFormErrors(wasm, PAIR, PAIR_INFO, form, LBTC, FMT)).toEqual({})
    const result = proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT)
    const limits = proposalLimits(wasm, PAIR, 1000n * 10n ** 8n, 30)
    expect(result.proposal).toEqual({
      principal: 1000n * 10n ** 8n,
      collateral: limits.minCollateral,
      repayment: limits.minRepayment,
      days: 30,
      aprBps: 600,
    })
  })
})

describe('editProposalForm', () => {
  it('raises the collateral to the least for a larger principal', () => {
    const state = edit(opened(), 'principal', '3950')
    expect(state.form.collateral).toBe('0.079')
  })

  it('follows the least down while the borrower has typed no collateral', () => {
    const state = edit(edit(opened(), 'principal', '3950'), 'principal', '2000')
    expect(state.form.collateral).toBe('0.04')
  })

  it('keeps the collateral typed when it is above the least for the new principal', () => {
    let state = edit(opened(), 'collateral', '0.1')
    state = edit(state, 'principal', '3950')
    expect(state.form.collateral).toBe('0.1')
    state = edit(state, 'principal', '1000')
    expect(state.form.collateral).toBe('0.1')
  })

  it('raises the collateral typed to the least, and returns to it when the principal drops', () => {
    let state = edit(opened(), 'collateral', '0.05')
    state = edit(state, 'principal', '5000')
    expect(state.form.collateral).toBe('0.1')
    // A principal on its way to a larger figure must not leave the collateral raised.
    state = edit(state, 'principal', '2000')
    expect(state.form.collateral).toBe('0.05')
  })

  it('keeps the collateral as typed, with its own zeros, when it covers the least', () => {
    const state = edit(edit(opened(), 'collateral', '0.050'), 'principal', '2000')
    expect(state.form.collateral).toBe('0.050')
  })

  it('raises a collateral typed below the least when the term changes', () => {
    let state = edit(opened(), 'collateral', '0.01')
    expect(state.form.collateral).toBe('0.01')
    state = edit(state, 'days', '45')
    expect(state.form).toMatchObject({ days: '45', collateral: '0.02' })
  })

  it('replaces a collateral typed that is not an amount with the least', () => {
    const state = edit(edit(opened(), 'collateral', '0.0x'), 'principal', '1500')
    expect(state.form.collateral).toBe('0.03')
  })

  it('leaves the collateral alone while the principal is not an amount', () => {
    let state = edit(opened(), 'principal', '')
    expect(state.form.collateral).toBe('0.02')
    state = edit(state, 'principal', '12.')
    expect(state.form.collateral).toBe('0.02')
  })

  it('leaves the collateral alone when the APR changes', () => {
    const state = edit(edit(opened(), 'collateral', '0.01'), 'aprPercent', '7')
    expect(state.form).toMatchObject({ collateral: '0.01', aprPercent: '7' })
  })
})

describe('proposalOfForm', () => {
  it("gives the errors of the lender's terms and no proposal", () => {
    const form = { principal: '999', days: '29', collateral: '0.01', aprPercent: '5.99' }
    const result = proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT)
    expect(result.proposal).toBeNull()
    expect(Object.keys(result.errors ?? {}).sort()).toEqual(['aprPercent', 'days', 'principal'])
  })

  it('repays at the APR typed over the days typed', () => {
    const form = { principal: '5000', days: '90', collateral: '0.1', aprPercent: '7.25' }
    const result = proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT)
    expect(result.errors).toBeNull()
    expect(result.proposal?.repayment).toBe(
      wasm.minRepayment(5000n * 10n ** 8n, 725, 90 * BLOCKS_PER_DAY),
    )
    expect(result.proposal?.aprBps).toBe(725)
  })

  // Review focus 3, O9: the lender refuses collateral above 2^44 base units and a full repayment
  // above 2^50 − 2, so the borrower's form does too. 2^44 base units of an asset with 8 decimals
  // are 175,921.86044416.
  it('takes collateral of 2^44 base units, and refuses one more', () => {
    const form = {
      principal: '5000',
      days: '90',
      collateral: '175921.86044416',
      aprPercent: '7.25',
    }
    expect(proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT).proposal?.collateral).toBe(
      1n << 44n,
    )
    expect(
      proposalOfForm(
        wasm,
        PAIR,
        PAIR_INFO,
        typedIn({ ...form, collateral: '175921.86044417' }),
        FMT,
      ),
    ).toEqual({
      proposal: null,
      errors: { collateral: TOO_MUCH_COLLATERAL },
    })
  })

  // No pair of these terms reaches a repayment of 2^50 base units: the rule is checked directly.
  it('takes a full repayment of 2^50 − 2 base units, and refuses one more', () => {
    expect(offerBoundsErrors(wasm, 1n << 44n, (1n << 50n) - 2n)).toBeNull()
    expect(offerBoundsErrors(wasm, 1n, (1n << 50n) - 1n)).toEqual({
      aprPercent: TOO_MUCH_REPAYMENT,
    })
    expect(offerBoundsErrors(wasm, (1n << 44n) + 1n, (1n << 50n) - 1n)).toEqual({
      collateral: TOO_MUCH_COLLATERAL,
    })
  })

  // The text names the field that is out of bounds, and is right about which way: a collateral
  // below 1 is not "above what a lender can accept".
  it('says that a collateral or a repayment of zero is too little, not too much', () => {
    expect(offerBoundsErrors(wasm, 0n, 11_000n)).toEqual({
      collateral: 'The collateral must be more than zero.',
    })
    expect(offerBoundsErrors(wasm, 1n, 0n)).toEqual({
      aprPercent: 'The repayment must be more than zero.',
    })
  })

  it("refuses a message a byte over its limit with the counter's error, sends one at it", () => {
    const { form } = opened()
    // 728 emoji of 4 bytes and 3 bytes of ASCII: 2915 bytes, counted in UTF-8
    const atLimit = '😀'.repeat(728) + 'abc'
    expect(proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT, atLimit + 'd')).toEqual({
      proposal: null,
      errors: { message: 'The message is 2916 bytes; at most 2915 fit.' },
    })
    expect(
      proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT, atLimit).proposal?.message,
    ).toBe(atLimit)
  })

  it('sends no message for an empty or blank one, and a message exactly as typed', () => {
    const { form } = opened()
    for (const blank of [undefined, '', ' \n\t ']) {
      const result = proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT, blank)
      expect(result.errors).toBeNull()
      expect(result.proposal).not.toHaveProperty('message')
    }
    const typed = '  Two lines,\nkept as typed.  '
    expect(proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT, typed).proposal?.message).toBe(
      typed,
    )
  })

  it('refuses an interest the creation cannot carry', () => {
    const form = { principal: '1000', days: '180', collateral: '0.02', aprPercent: '1400' }
    expect(proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(form), FMT)).toEqual({
      proposal: null,
      errors: {
        aprPercent: 'The interest over this term cannot be above 655.35 % of the principal.',
      },
    })
  })
})

// Review focus 3: a key with no published terms takes any figures within the app-wide limits, and
// each field refuses what no lender could accept.
describe('without published terms', () => {
  it('opens empty', () => {
    expect(openProposalForm(wasm, null, PAIR_INFO, LBTC).form).toEqual({
      principal: '',
      days: '',
      collateral: '',
      aprPercent: '',
    })
  })

  it('leaves the collateral as typed when the principal changes', () => {
    const editNoTerms = (
      state: ProposalFormState,
      field: keyof ProposalFormState['form'],
      value: string,
    ) => editProposalForm(wasm, null, PAIR_INFO, state, field, value)
    let state = openProposalForm(wasm, null, PAIR_INFO, LBTC)
    state = editNoTerms(state, 'principal', '5000')
    expect(state.form).toMatchObject({ principal: '5000', collateral: '' })
    state = editNoTerms(state, 'collateral', '0.085')
    state = editNoTerms(state, 'principal', '20000')
    state = editNoTerms(state, 'days', '90')
    expect(state.form).toEqual({
      principal: '20000',
      days: '90',
      collateral: '0.085',
      aprPercent: '',
    })
  })

  it('keeps the app-wide limits, and only those', () => {
    const errors = (form: ProposalForm) =>
      proposalOfForm(wasm, null, PAIR_INFO, typedIn(form), FMT).errors
    const ok = { principal: '5000', days: '90', collateral: '0.085', aprPercent: '7' }
    expect(proposalOfForm(wasm, null, PAIR_INFO, typedIn(ok), FMT).proposal).toMatchObject({
      principal: 500_000_000_000n,
      collateral: 8_500_000n,
      days: 90,
      aprBps: 700,
      repayment: repaymentAt(wasm, 500_000_000_000n, 700, 90),
    })
    expect(errors({ ...ok, principal: '0' })?.principal).toBe('Enter an amount above zero.')
    expect(errors({ ...ok, days: '3651' })?.days).toBe('Enter a whole number of days, 1 to 3,650.')
    expect(errors({ ...ok, days: '0' })?.days).toBe('Enter a whole number of days, 1 to 3,650.')
    expect(errors({ ...ok, collateral: '175921.86044417' })?.collateral) // 2^44 + 1 base units
      .toBe('The collateral is more than a lender can accept: ask for less.')
    expect(errors({ ...ok, aprPercent: '3000', days: '90' })?.aprPercent).toBe(
      'The interest over this term cannot be above 655.35 % of the principal.',
    )
    // a principal below any lender's minimum is fine here: no terms apply
    expect(errors({ ...ok, principal: '0.001' })).toBeNull()
  })

  it('parses each field as the terms do, with the same messages', () => {
    const errors = (form: ProposalForm) =>
      proposalOfForm(wasm, null, PAIR_INFO, typedIn(form), FMT).errors
    const typed = { principal: '12x', days: '1.5', collateral: '0.123456789', aprPercent: '6.255' }
    expect(errors(typed)).toEqual(proposalFormErrors(wasm, PAIR, PAIR_INFO, typed, LBTC, FMT))
    // 2^32 basis points, one above `u32::MAX`: both forms refuse it the same way.
    const tooLarge = { principal: '5000', days: '90', collateral: '0.1', aprPercent: '42949672.96' }
    expect(errors(tooLarge)).toEqual({ aprPercent: 'The APR is too large.' })
    expect(proposalFormErrors(wasm, PAIR, PAIR_INFO, tooLarge, LBTC, FMT)).toEqual({
      aprPercent: 'The APR is too large.',
    })
  })
})

// F2: a lender's link to a key without terms opens on an empty form, with no error until a field is
// typed into; nothing is sent while a field is empty.
describe('an empty field without published terms', () => {
  const BLANK: ProposalForm = { principal: '', days: '', collateral: '', aprPercent: '' }
  const OK: ProposalForm = { principal: '5000', days: '90', collateral: '0.085', aprPercent: '7' }

  it('opens without an error, and makes no proposal', () => {
    expect(proposalOfForm(wasm, null, PAIR_INFO, typedIn(BLANK), FMT)).toEqual({
      proposal: null,
      errors: {},
    })
    // Blank is empty: spaces alone are not yet a figure.
    const spaces = { principal: ' ', days: '\t', collateral: '  ', aprPercent: ' ' }
    expect(proposalOfForm(wasm, null, PAIR_INFO, typedIn(spaces), FMT)).toEqual({
      proposal: null,
      errors: {},
    })
  })

  it('makes no proposal while any one field is empty, and says nothing of it', () => {
    for (const field of ['principal', 'days', 'collateral', 'aprPercent'] as const) {
      expect(proposalOfForm(wasm, null, PAIR_INFO, typedIn({ ...OK, [field]: '' }), FMT)).toEqual({
        proposal: null,
        errors: {},
      })
    }
  })

  it('checks the fields typed, and the message', () => {
    expect(
      proposalOfForm(
        wasm,
        null,
        PAIR_INFO,
        typedIn({ ...BLANK, principal: '12x', days: '0' }),
        FMT,
      ),
    ).toEqual({
      proposal: null,
      errors: {
        principal: 'Enter a number, such as 12 or 0.5.',
        days: 'Enter a whole number of days, 1 to 3,650.',
      },
    })
    const tooLong = '😀'.repeat(729)
    expect(proposalOfForm(wasm, null, PAIR_INFO, typedIn(BLANK), FMT, tooLong)).toEqual({
      proposal: null,
      errors: { message: 'The message is 2916 bytes; at most 2915 fit.' },
    })
  })

  // The lender's terms path is unchanged: it opens on figures, and a field emptied there still
  // says what to type (`proposalFormErrors`).
  it("leaves the lender's terms path as it is", () => {
    expect(proposalFormErrors(wasm, PAIR, PAIR_INFO, BLANK, LBTC, FMT)).toEqual({
      principal: 'Enter a number, such as 12 or 0.5.',
      days: 'Enter a whole number of days.',
      collateral: 'Enter a number, such as 12 or 0.5.',
      aprPercent: 'Enter the APR as a percent, such as 6 or 6.25.',
    })
    expect(
      proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn({ ...opened().form, principal: '' }), FMT),
    ).toEqual({
      proposal: null,
      errors: { principal: 'Enter a number, such as 12 or 0.5.' },
    })
  })
})

it("hints the lender's limits, or the app's without terms", () => {
  const least = wasm.minCollateral(5000n * 10n ** 8n, BigInt(PAIR.max_principal_per_collateral))
  const leastText = `${formatCollateralUnits(least, PAIR_INFO.collateral.decimals)} ${PAIR_INFO.collateral.symbol}`
  expect(proposalHints(wasm, PAIR, PAIR_INFO, '5000', FMT)).toEqual({
    principal: '1,000 to 50,000 TEST',
    days: '30 to 180 days',
    collateral: `At least ${leastText} for this amount`,
    aprPercent: 'At least 6 %',
  })
  // No principal yet: no least collateral to name.
  expect(proposalHints(wasm, PAIR, PAIR_INFO, '', FMT).collateral).toBeNull()
  expect(proposalHints(wasm, null, PAIR_INFO, '5000', FMT)).toEqual({
    principal: null,
    days: '1 to 3,650 days',
    collateral: null,
    aprPercent: null,
  })
})

it("writes the summary's figures", () => {
  expect(
    summaryFigures(
      {
        principal: 500_000_000_000n,
        collateral: 8_500_000n,
        repayment: 508_630_000_000n,
        days: 90,
        aprBps: 700,
      },
      PAIR_INFO,
      FMT,
    ),
  ).toEqual({ repayment: '5,086.30 TEST', interest: '86.30 TEST', collateral: '0.085 tL-BTC' })
})

it('writes the principal with two decimals at least, the collateral without trailing zeros', () => {
  expect(
    outsiderFigures(
      { principal: 500_050_000_000n, collateral: 50_000_000n },
      { form: { principal: '5000.5', collateral: '0.5' }, collateralInput: LBTC },
      PAIR_INFO,
      FMT,
    ),
  ).toEqual({ principal: '5,000.50 TEST', collateral: '0.5 tL-BTC' })
  // 25,000 TEST at 50,000 TEST per tL-BTC needs 0.5 tL-BTC exactly.
  expect(proposalHints(wasm, PAIR, PAIR_INFO, '25000', FMT).collateral).toBe(
    'At least 0.5 tL-BTC for this amount',
  )
  const odd = { ...PAIR, min_principal: '100050000000' }
  expect(proposalHints(wasm, odd, PAIR_INFO, '', FMT).principal).toBe('1,000.50 to 50,000 TEST')
})

it('blurs the figures of the proposal, or as typed while the form makes none', () => {
  expect(
    outsiderFigures(
      { principal: 500_000_000_000n, collateral: 8_500_000n },
      { form: { principal: '5000.0', collateral: '0.0850' }, collateralInput: LBTC },
      PAIR_INFO,
      FMT,
    ),
  ).toEqual({ principal: '5,000 TEST', collateral: '0.085 tL-BTC' })
  expect(
    outsiderFigures(
      null,
      { form: { principal: ' 12x ', collateral: '' }, collateralInput: LBTC },
      PAIR_INFO,
      FMT,
    ),
  ).toEqual({
    principal: '12x TEST',
    collateral: '— tL-BTC',
  })
})

describe('the words of the summary', () => {
  it('writes a repayment exactly, never rounded', () => {
    const proposal = {
      principal: 500_000_000_000n,
      collateral: 22_587_053n,
      repayment: 508_630_136_987n,
      days: 90,
      aprBps: 700,
    }
    expect(summaryFigures(proposal, PAIR_INFO, FMT)).toEqual({
      repayment: '5,086.30136987 TEST',
      interest: '86.30136987 TEST',
      collateral: '0.22587053 tL-BTC',
    })
  })

  it('names what a loan pays out and what it repays, as the one rule writes them', () => {
    expect(loanAmounts(2_000_000_000_000n, 302_140_000_000n, PAIR_INFO.principal)).toEqual({
      receive: '20,000 TEST',
      repay: '3,021.40 TEST',
    })
    // A whole repayment has no decimals.
    expect(loanAmounts(2_000_000_000_000n, 300_000_000_000n, PAIR_INFO.principal)).toEqual({
      receive: '20,000 TEST',
      repay: '3,000 TEST',
    })
  })

  it('dates the end of a term the days and the margin after now', () => {
    const now = new Date('2026-11-12T12:00:00Z')
    const tip = 3_000_000
    const ends = dateAfterBlocks(now, proposalExpiry(tip, 90) - tip)
    expect(ends.toISOString()).toBe('2027-02-10T13:00:00.000Z')
    expect(formatDay(ends, 'UTC')).toBe('10 February 2027')
  })

  it('says how long ago terms were published', () => {
    const now = Date.parse('2026-11-15T12:00:00Z')
    const at = (ms: number) => Math.floor((now - ms) / 1000)
    expect(timeAgo(at(20_000), now)).toBe('just now')
    expect(timeAgo(at(-60_000), now)).toBe('just now')
    expect(timeAgo(at(5 * 60_000), now)).toBe('5 minutes ago')
    expect(timeAgo(at(3 * 3_600_000 + 1_000), now)).toBe('3 hours ago')
    expect(timeAgo(at(30 * 3_600_000), now)).toBe('yesterday')
    expect(timeAgo(at(3 * 86_400_000), now)).toBe('3 days ago')
    expect(timeAgo(at(400 * 86_400_000), now)).toBe('last year')
  })
})

// Handoff item 5: in sats, "You lock" takes whole sats, its hint and its error name sats, and the
// form writes every collateral figure in sats. At 50,000 TEST per tL-BTC, 4,000 TEST needs
// 0.08 tL-BTC, 8,000,000 tLsats.
describe('in sats', () => {
  const FORM: ProposalForm = { principal: '4000', days: '90', collateral: '0.085', aprPercent: '7' }

  it('follows the principal with the least in whole sats', () => {
    const edit = (state: ProposalFormState, field: keyof ProposalForm, value: string) =>
      editProposalForm(wasm, PAIR, PAIR_INFO, state, field, value)
    expect(edit(opened(SATS), 'principal', '3950').form.collateral).toBe('7900000')
    const typed = edit(edit(opened(SATS), 'collateral', '10000000'), 'principal', '3950')
    expect(typed.form.collateral).toBe('10000000')
  })

  it('takes whole sats, grouped or not, for the proposal the same amount makes in tL-BTC', () => {
    const inLbtc = proposalOfForm(wasm, PAIR, PAIR_INFO, typedIn(FORM), FMT)
    expect(inLbtc.proposal?.collateral).toBe(8_500_000n)
    for (const collateral of ['8,500,000', '8500000', ' 8,500,000 ']) {
      const inSats = typedIn({ ...FORM, collateral }, SATS)
      expect(proposalOfForm(wasm, PAIR, PAIR_INFO, inSats, SATS_FMT)).toEqual(inLbtc)
    }
  })

  it('refuses a collateral in tL-BTC, with or without terms', () => {
    const whole = {
      collateral:
        'Enter a whole number of tLsats, with no decimals: 1 tL-BTC is 100,000,000 tLsats.',
    }
    for (const pair of [PAIR, null]) {
      expect(proposalOfForm(wasm, pair, PAIR_INFO, typedIn(FORM, SATS), SATS_FMT)).toEqual({
        proposal: null,
        errors: whole,
      })
    }
  })

  it('names the least in sats, in the hint and in the error', () => {
    expect(proposalHints(wasm, PAIR, PAIR_INFO, '4000', SATS_FMT).collateral).toBe(
      'At least 8,000,000 tLsats for this amount',
    )
    const below = { ...FORM, collateral: '7,999,999' }
    expect(proposalFormErrors(wasm, PAIR, PAIR_INFO, below, SATS, SATS_FMT)).toEqual({
      collateral: 'The lender needs at least 8,000,000 tLsats for this principal.',
    })
  })

  it('writes the summary and what everyone else sees in sats, where tL-BTC writes 0.085', () => {
    const proposal = {
      principal: 400_000_000_000n,
      collateral: 8_500_000n,
      repayment: 406_904_000_000n,
      days: 90,
      aprBps: 700,
    }
    expect(summaryFigures(proposal, PAIR_INFO, FMT).collateral).toBe('0.085 tL-BTC')
    expect(summaryFigures(proposal, PAIR_INFO, SATS_FMT)).toEqual({
      repayment: '4,069.04 TEST',
      interest: '69.04 TEST',
      collateral: '8,500,000 tLsats',
    })
    const typed = typedIn({ ...FORM, collateral: '8500000' }, SATS)
    expect(outsiderFigures(proposal, typed, PAIR_INFO, SATS_FMT).collateral).toBe(
      '8,500,000 tLsats',
    )
    const unfinished = { form: { principal: '', collateral: ' 85x ' }, collateralInput: SATS }
    expect(outsiderFigures(null, unfinished, PAIR_INFO, SATS_FMT)).toEqual({
      principal: '— TEST',
      collateral: '85x tLsats',
    })
  })
})

// The controller's ruling on handoff item 5: switching the unit while a collateral is typed never
// changes the amount; the text is written again in the new unit.
describe('switchCollateralUnit', () => {
  const edit = (state: ProposalFormState, field: keyof ProposalForm, value: string) =>
    editProposalForm(wasm, PAIR, PAIR_INFO, state, field, value)

  it('keeps the amount typed: 0.085 tL-BTC is 8500000 tLsats, and back', () => {
    const form: ProposalForm = {
      principal: '4000',
      days: '90',
      collateral: '0.085',
      aprPercent: '7',
    }
    const inLbtc: ProposalFormState = { form, typedCollateral: '0.085', collateralInput: LBTC }
    const inSats = switchCollateralUnit(inLbtc, SATS)
    expect(inSats).toEqual({
      form: { ...form, collateral: '8500000' },
      typedCollateral: '8500000',
      collateralInput: SATS,
    })
    const proposal = proposalOfForm(wasm, PAIR, PAIR_INFO, inSats, SATS_FMT).proposal
    expect(proposal?.collateral).toBe(8_500_000n)
    expect(proposal).toEqual(proposalOfForm(wasm, PAIR, PAIR_INFO, inLbtc, FMT).proposal)
    expect(switchCollateralUnit(inSats, LBTC)).toEqual(inLbtc)
  })

  it('returns the state itself while the unit is the same', () => {
    const state = edit(opened(), 'collateral', '0.0850')
    expect(switchCollateralUnit(state, LBTC)).toBe(state)
    expect(switchCollateralUnit(state, collateralInput('lbtc', PAIR_INFO.collateral, 'x'))).toBe(
      state,
    )
  })

  it('converts the collateral typed too, so it stays the floor in the new unit', () => {
    let state = switchCollateralUnit(edit(opened(), 'collateral', '0.1'), SATS)
    expect(state.form.collateral).toBe('10000000')
    state = edit(state, 'principal', '6000')
    expect(state.form.collateral).toBe('12000000')
    state = edit(state, 'principal', '1000')
    expect(state.form.collateral).toBe('10000000')
  })

  it('keeps a text that is no amount as typed, with no floor, as there is no amount to keep', () => {
    const notAmount = edit(opened(), 'collateral', '0.0x')
    expect(switchCollateralUnit(notAmount, SATS)).toEqual({
      ...notAmount,
      typedCollateral: null,
      collateralInput: SATS,
    })
    const blank = edit(opened(SATS), 'collateral', '')
    expect(switchCollateralUnit(blank, LBTC)).toEqual({
      ...blank,
      typedCollateral: null,
      collateralInput: LBTC,
    })
  })

  // Fix round 1 (the review's trace): a collateral typed that the old unit refused is no amount,
  // so no floor; kept, the new unit would read it and write it into the field later.
  it('drops a collateral typed that the old unit refused, though the new unit reads it', () => {
    const sats = edit(edit(opened(SATS), 'collateral', '0.5'), 'principal', '3950')
    expect(sats).toMatchObject({ form: { collateral: '7900000' }, typedCollateral: '0.5' })
    const lbtc = switchCollateralUnit(sats, LBTC)
    expect(lbtc).toMatchObject({ form: { collateral: '0.079' }, typedCollateral: null })
    expect(edit(lbtc, 'principal', '4000').form.collateral).toBe('0.08')

    const typedLbtc = edit(edit(opened(), 'collateral', '8,500,000'), 'principal', '3950')
    expect(typedLbtc).toMatchObject({ form: { collateral: '0.079' }, typedCollateral: '8,500,000' })
    const inSats = switchCollateralUnit(typedLbtc, SATS)
    expect(inSats).toMatchObject({ form: { collateral: '7900000' }, typedCollateral: null })
    expect(edit(inSats, 'principal', '4000').form.collateral).toBe('8000000')
  })

  // The controller's ruling: the field's own text that the old unit refused stays as typed. It was
  // no amount; the new unit reads it, and shows beside it and in the summary. Read so, it is what
  // the borrower typed, in the unit it is now read in: the floor the collateral keeps.
  it("keeps the field's text the old unit refused, which the new unit then reads", () => {
    const refused = edit(opened(SATS), 'collateral', '0.5')
    const lbtc = switchCollateralUnit(refused, LBTC)
    expect(lbtc).toEqual({
      form: { ...refused.form, collateral: '0.5' },
      typedCollateral: '0.5',
      collateralInput: LBTC,
    })
    const proposal = proposalOfForm(wasm, PAIR, PAIR_INFO, lbtc, FMT).proposal
    expect(proposal?.collateral).toBe(50_000_000n)
    expect(proposal && summaryFigures(proposal, PAIR_INFO, FMT).collateral).toBe('0.5 tL-BTC')

    const grouped = switchCollateralUnit(edit(opened(), 'collateral', '8,500,000'), SATS)
    expect(grouped).toMatchObject({
      form: { collateral: '8,500,000' },
      typedCollateral: '8,500,000',
    })
    expect(proposalOfForm(wasm, PAIR, PAIR_INFO, grouped, SATS_FMT).proposal?.collateral).toBe(
      8_500_000n,
    )
  })

  // Final-review fix: the kept text is the floor, so the next principal or term edit keeps it,
  // as it keeps any collateral the borrower typed ("never drops below what the borrower typed").
  it('keeps that text through the next principal or term edit, as the collateral typed', () => {
    const lbtc = switchCollateralUnit(edit(opened(SATS), 'collateral', '0.5'), LBTC)
    expect(edit(lbtc, 'principal', '5000').form.collateral).toBe('0.5')
    expect(edit(lbtc, 'days', '60').form.collateral).toBe('0.5')

    const sats = switchCollateralUnit(edit(opened(), 'collateral', '8,500,000'), SATS)
    const after = edit(sats, 'principal', '4000')
    expect(after.form.collateral).toBe('8,500,000')
    expect(SATS.parse(after.form.collateral)).toBe(8_500_000n)
    // Still a floor, not a fixed amount: a principal whose least is above it lifts the collateral.
    expect(edit(sats, 'principal', '5000').form.collateral).toBe('10000000')
  })

  it('lets the collateral follow the least when both units refuse the text', () => {
    const refusedTwice = switchCollateralUnit(edit(opened(), 'collateral', '0.0x'), SATS)
    expect(refusedTwice).toMatchObject({ form: { collateral: '0.0x' }, typedCollateral: null })
    expect(edit(refusedTwice, 'principal', '3950').form.collateral).toBe('7900000')
    const blank = switchCollateralUnit(edit(opened(SATS), 'collateral', ''), LBTC)
    expect(edit(blank, 'principal', '3950').form.collateral).toBe('0.079')
  })
})

// Battle-test finding F2: interest rounds up to the principal's smallest unit, so the amounts can
// make a higher APR than the one typed, and every screen after sending shows that one. Testnet's
// TEST counts 3 decimals: its smallest unit is 0.001 TEST.
describe('roundedUpApr', () => {
  const TEST_3: TermsPair = {
    principal: { id: 'a0'.repeat(32), decimals: 3, symbol: 'TEST' },
    collateral: PAIR_INFO.collateral,
  }
  const FMT_3: AmountFormat = {
    ...FMT,
    principal: units => `${formatPrincipalUnits(units, 3)} TEST`,
  }
  /** `principal` base units over `days` at `aprBps`, repaid as the form repays it. */
  const at = (principal: bigint, days: number, aprBps: number) => ({
    principal,
    days,
    aprBps,
    repayment: repaymentAt(wasm, principal, aprBps, days),
  })

  it('names the APR of 2 TEST for 7 days at 5 %: 5.21 %, the interest rounded up', () => {
    const proposal = at(2_000n, 7, 500)
    expect(summaryFigures({ ...proposal, collateral: 1n }, TEST_3, FMT_3).interest).toBe(
      '0.002 TEST',
    )
    expect(roundedUpApr(wasm, proposal, FMT_3)).toEqual({
      apr: '5.21 %',
      step: '0.001 TEST',
      warning: false,
    })
  })

  it('warns at 36.5 % for 1 TEST for 1 day at 5 %, as the form makes it', () => {
    const form = { principal: '1', days: '1', collateral: '0.001', aprPercent: '5' }
    const { proposal } = proposalOfForm(wasm, null, TEST_3, typedIn(form), FMT_3)
    expect(proposal?.repayment).toBe(1_001n)
    expect(proposal && roundedUpApr(wasm, proposal, FMT_3)).toEqual({
      apr: '36.5 %',
      step: '0.001 TEST',
      warning: true,
    })
  })

  it('says nothing when the amounts make the APR typed', () => {
    // 4.93150… TEST of interest rounds up to 4.932 TEST, still 6 % a year.
    expect(roundedUpApr(wasm, at(1_000_000n, 30, 600), FMT_3)).toBeNull()
    // The canvas's 5,000 USDt for 90 days at 7 %, at 8 decimals.
    expect(roundedUpApr(wasm, at(500_000_000_000n, 90, 700), FMT)).toBeNull()
    expect(roundedUpApr(wasm, at(1_000n, 7, 0), FMT_3)).toBeNull()
  })

  it('warns from 1.5 times the APR typed', () => {
    // 1 TEST for 4 days: 0.001 TEST of interest is 9.12 % a year, 1.5 times 6.08 %.
    expect(roundedUpApr(wasm, at(1_000n, 4, 608), FMT_3)).toEqual({
      apr: '9.12 %',
      step: '0.001 TEST',
      warning: true,
    })
    expect(roundedUpApr(wasm, at(1_000n, 4, 609), FMT_3)).toEqual({
      apr: '9.12 %',
      step: '0.001 TEST',
      warning: false,
    })
  })
})

// Battle-test finding F8: "You lock" above what the wallet can lock says what the wallet holds, in
// the unit the field takes, and the most a proposal can lock: `creationMaxCollateral`, the rule
// that keeps "Lock collateral and send" disabled. A wallet of 202,140 sats in five coins, after a
// split, can lock 198,140 of them.
describe('walletCollateralError', () => {
  const WALLET = { holds: 202_140n, canLock: 198_140n }
  const FORM: ProposalForm = { principal: '1', days: '1', collateral: '1', aprPercent: '5' }
  const typing = (collateral: string, input = LBTC) => typedIn({ ...FORM, collateral }, input)

  it('names what the wallet holds and can lock, in tL-BTC', () => {
    expect(walletCollateralError(typing('1'), null, WALLET, FMT)).toBe(
      'Your wallet holds 0.0020214 tL-BTC in confirmed coins. You can lock up to 0.0019814 ' +
        'tL-BTC: a proposal needs the rest for its tokens and its fee.',
    )
    expect(walletCollateralError(typing('0.00198141'), null, WALLET, FMT)).not.toBeNull()
    expect(walletCollateralError(typing('0.0019814'), null, WALLET, FMT)).toBeNull()
  })

  it('names them in sats, when the field takes sats', () => {
    expect(walletCollateralError(typing('100,000,000', SATS), null, WALLET, SATS_FMT)).toBe(
      'Your wallet holds 202,140 tLsats in confirmed coins. You can lock up to 198,140 tLsats: ' +
        'a proposal needs the rest for its tokens and its fee.',
    )
    expect(walletCollateralError(typing('198141', SATS), null, WALLET, SATS_FMT)).not.toBeNull()
    expect(walletCollateralError(typing('198,140', SATS), null, WALLET, SATS_FMT)).toBeNull()
  })

  it('says when the coins cannot lock any collateral', () => {
    const dust = { holds: 3n, canLock: 0n }
    expect(walletCollateralError(typing('0.00000001'), null, dust, FMT)).toBe(
      'Your wallet holds 0.00000003 tL-BTC in confirmed coins: a proposal needs all of it for ' +
        'its tokens and its fee.',
    )
    expect(walletCollateralError(typing('1', SATS), null, dust, SATS_FMT)).toBe(
      'Your wallet holds 3 tLsats in confirmed coins: a proposal needs all of it for its tokens ' +
        'and its fee.',
    )
  })

  // With fewer coins than a proposal spends, the coin notice says why sending waits, and the rule
  // gives no most: the field says only what is certain, that the wallet holds less.
  it('names only what the wallet holds while it has too few coins', () => {
    const few = { holds: 202_140n, canLock: null }
    expect(walletCollateralError(typing('1'), null, few, FMT)).toBe(
      'Your wallet holds 0.0020214 tL-BTC in confirmed coins.',
    )
    expect(walletCollateralError(typing('202141', SATS), null, few, SATS_FMT)).toBe(
      'Your wallet holds 202,140 tLsats in confirmed coins.',
    )
    expect(walletCollateralError(typing('0.0020214'), null, few, FMT)).toBeNull()
  })

  it("says nothing without the wallet's coins, an amount, or over the field's own error", () => {
    expect(walletCollateralError(typing('1'), null, null, FMT)).toBeNull()
    expect(walletCollateralError(typing(''), null, WALLET, FMT)).toBeNull()
    expect(walletCollateralError(typing('1x'), null, WALLET, FMT)).toBeNull()
    expect(walletCollateralError(typing('1', SATS), null, WALLET, SATS_FMT)).toBeNull()
    const own = { collateral: 'The lender needs at least 1 tL-BTC for this principal.' }
    expect(walletCollateralError(typing('1'), own, WALLET, FMT)).toBeNull()
    expect(
      walletCollateralError(typing('1'), { principal: 'Enter an amount.' }, WALLET, FMT),
    ).not.toBeNull()
  })
})
