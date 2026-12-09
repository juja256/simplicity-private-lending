import { describe, expect, it } from 'vitest'

import { unitRuns } from './unitRuns'

/** The text back from its runs: the runs only cut it, never change a character. */
const joined = (text: string) =>
  unitRuns(text)
    .map(run => (run.kind === 'text' ? run.text : run.figure + run.unit))
    .join('')

describe('unitRuns', () => {
  it('finds a figure and its unit, as the writers join them with a plain space', () => {
    // F12: "0.00002 tL-BTC" broke on a phone at the hyphen inside the unit.
    expect(unitRuns('0.00002 tL-BTC')).toEqual([
      { kind: 'unit', figure: '0.00002 ', unit: 'tL-BTC' },
    ])
    expect(unitRuns('at most 0.00002 tL-BTC')).toEqual([
      { kind: 'text', text: 'at most ' },
      { kind: 'unit', figure: '0.00002 ', unit: 'tL-BTC' },
    ])
    expect(unitRuns('24,320.55 USDt')).toEqual([
      { kind: 'unit', figure: '24,320.55 ', unit: 'USDt' },
    ])
    expect(unitRuns('2,000 tLsats')).toEqual([{ kind: 'unit', figure: '2,000 ', unit: 'tLsats' }])
    expect(unitRuns('1,000 sats')).toEqual([{ kind: 'unit', figure: '1,000 ', unit: 'sats' }])
    expect(unitRuns('7 %')).toEqual([{ kind: 'unit', figure: '7 ', unit: '%' }])
  })

  it('keeps a unit with a hyphen whole where no figure comes before it', () => {
    expect(unitRuns('Up to 50,000 TEST per tL-BTC')).toEqual([
      { kind: 'text', text: 'Up to ' },
      { kind: 'unit', figure: '50,000 ', unit: 'TEST' },
      { kind: 'text', text: ' per ' },
      { kind: 'unit', figure: '', unit: 'tL-BTC' },
    ])
  })

  it('finds every amount in a row that is a sentence, and leaves its words as text', () => {
    const coins = '1 now, 5 after: 4 of 0.00002 L-BTC and 1 of at least 0.00184 L-BTC'
    expect(unitRuns(coins).filter(run => run.kind === 'unit')).toEqual([
      { kind: 'unit', figure: '0.00002 ', unit: 'L-BTC' },
      { kind: 'unit', figure: '0.00184 ', unit: 'L-BTC' },
    ])
    expect(joined(coins)).toBe(coins)
  })

  it('takes a word after a figure for no unit', () => {
    for (const text of [
      '30 days',
      '1 and 2',
      'Due in 3 h',
      'block 2,749,742',
      '2 confirmations',
      'by 29 January 2027',
    ]) {
      expect(unitRuns(text), text).toEqual([{ kind: 'text', text }])
    }
  })

  it('reads no unit inside a word, a key or a figure written without a space', () => {
    for (const text of ['lk1cgekyj60evaskkfdrjmzzauzz05', '6.25%', '~3h', 'x-only', 'Pending…']) {
      expect(unitRuns(text), text).toEqual([{ kind: 'text', text }])
    }
  })

  it('cuts nothing out and changes no character', () => {
    for (const text of [
      '',
      'At most 300 tLsats',
      '3,000 TEST and 0.04 tL-BTC, 0.02 released.',
      'The lender’s lowest APR is 6 %.',
    ]) {
      expect(joined(text)).toBe(text)
    }
    expect(unitRuns('')).toEqual([])
  })
})
