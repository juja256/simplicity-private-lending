import { describe, expect, it } from 'vitest'

import { ExternalLink } from '@/constants/links'

import {
  ANCHORS,
  EXAMPLE_LOAN,
  HERO,
  HIDDEN_GROUPS,
  landingNetwork,
  LOAN_STEPS,
  ROLES,
  SECTION_IDS,
} from './landingContent'

describe('the landing content', () => {
  it('points every in-page anchor at a section', () => {
    const inPage = ANCHORS.filter(a => a.href.startsWith('#')).map(a => a.href.slice(1))
    expect(inPage).toEqual(['hidden', 'how', 'lenders'])
    expect(inPage.every(id => Object.values(SECTION_IDS).includes(id as never))).toBe(true)
    expect(ANCHORS.at(-1)).toEqual({ label: 'Docs', href: ExternalLink.Docs })
  })
  it('claims only what 5.5 allows', () => {
    const text = JSON.stringify([HERO, EXAMPLE_LOAN, HIDDEN_GROUPS, LOAN_STEPS, ROLES])
    expect(text).not.toMatch(/anonymous|unlinkab|nobody knows|invisible|untraceable/i)
    expect(text.match(/anonymity/gi)).toHaveLength(1)
    const notPromised = HIDDEN_GROUPS.find(g => g.kind === 'not-promised')
    expect(notPromised && 'text' in notPromised && notPromised.text).toMatch(/^Anonymity\. /)
  })
  it("says what a lookalike can't copy, where lenders read it (6.1)", () => {
    expect(ROLES[1].text).toContain(
      'Share your key or your link with clients: a lookalike can copy your name, not your key.',
    )
    expect(ROLES.map(r => r.action.label)).toEqual(['Borrow', 'Open the lender console'])
  })
  it('shows the same rows in both views, figures matching the large ones', () => {
    expect(EXAMPLE_LOAN.rows.map(r => r.label)).toEqual([
      'Collateral',
      'Principal',
      'Repayment',
      'Rate',
      'Term ends',
    ])
    expect(EXAMPLE_LOAN.rows.map(r => r.value)).toEqual(
      expect.arrayContaining(EXAMPLE_LOAN.figures),
    )
  })
})

describe('landingNetwork', () => {
  it('is the canvas on Liquid testnet', () => {
    expect(landingNetwork('liquidtestnet')).toEqual({
      tag: 'Liquid testnet demo',
      footer:
        'A demo on Liquid testnet, built with SimplicityHL contracts. Use test wallets and test assets.',
      testAssets: true,
    })
  })
  it('names regtest, with no faucet', () => {
    expect(landingNetwork('regtest')).toEqual({
      tag: 'Regtest demo',
      footer:
        'A demo on a local regtest network, built with SimplicityHL contracts. Use test wallets and test assets.',
      testAssets: false,
    })
  })
  it('says nothing of a test or a demo on Liquid', () => {
    const liquid = landingNetwork('liquid')
    expect(liquid).toEqual({
      tag: 'Liquid',
      footer: 'Confidential loans on Liquid, built with SimplicityHL contracts.',
      testAssets: false,
    })
    expect(JSON.stringify(Object.values(liquid))).not.toMatch(/test|demo/i)
  })
})
