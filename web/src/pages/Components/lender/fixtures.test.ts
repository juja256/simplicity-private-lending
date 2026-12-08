import { describe, expect, it, vi } from 'vitest'

import { termBlocksOf } from '@/privateLending/lenderTerms'
import { wasm } from '@/test/wasm'
import { formatPrincipalPerCollateral } from '@/utils/decimalText'

import { FIXTURE_PAIR, FIXTURE_PROPOSALS, FIXTURE_REVIEW, fixtureFormat } from './fixtures'

// The fixtures write their own pair; only the sats unit comes from the app's, which would read the
// build settings.
vi.mock('@/constants/network-config', () => ({
  NETWORK_CONFIG: { policyAssetSatsUnit: 'tLsats' },
}))

const { terms, figures } = FIXTURE_REVIEW

describe("Review's fixture", () => {
  it('is the loan the wasm makes of 5,000 USDt at 7 % for 90 days', () => {
    expect(termBlocksOf(terms.loanExpirationTime, FIXTURE_REVIEW.createdAt)).toBe(
      figures.termBlocks,
    )
    expect(terms.repaymentAmount).toBe(
      wasm.minRepayment(terms.principalAmount, Number(figures.aprBps), figures.termBlocks),
    )
    expect(wasm.aprBps(terms.principalAmount, terms.repaymentAmount, figures.termBlocks)).toBe(
      figures.aprBps,
    )
  })

  it('writes the repayment and its interest as Propose does', () => {
    const fmt = fixtureFormat('lbtc')
    expect(fmt.principal(terms.repaymentAmount)).toBe('5,086.30136987 USDt')
    expect(fmt.principal(terms.repaymentAmount - terms.principalAmount)).toBe('86.30136987 USDt')
  })

  it('is the first proposal of Proposals, with the rate its amounts give', () => {
    const [first] = FIXTURE_PROPOSALS.rows
    const fmt = fixtureFormat('lbtc')
    expect(first.principal).toBe(fmt.principal(terms.principalAmount))
    expect(first.collateral).toBe(terms.collateralAmount)
    const { principal, collateral } = FIXTURE_PAIR
    const rate = formatPrincipalPerCollateral(
      terms.principalAmount,
      terms.collateralAmount,
      principal.decimals,
      collateral.decimals,
    )
    expect(first.perCollateral).toBe(`${rate} ${principal.symbol}`)
  })
})
