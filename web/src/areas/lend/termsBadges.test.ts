import { describe, expect, it } from 'vitest'

import { termsBadges } from './termsBadges'

describe('termsBadges', () => {
  it('says Within, or each broken term, or why it was not checked', () => {
    expect(termsBadges({ kind: 'within' }, false, undefined)).toEqual([
      { tone: 'good', text: 'Within' },
    ])
    expect(
      termsBadges(
        { kind: 'outside', breaches: ['AprBelowMinimum'], labels: ['APR below 6 %'] },
        false,
        undefined,
      ),
    ).toEqual([{ tone: 'warning', text: 'APR below 6 %' }])
    expect(termsBadges({ kind: 'unknown', reason: 'no-terms' }, false, undefined)).toEqual([
      { tone: 'warning', text: 'No terms published' },
    ])
    expect(termsBadges({ kind: 'unknown', reason: 'unverified' }, false, undefined)).toEqual([
      { tone: 'warning', text: 'Your terms do not verify' },
    ])
    expect(termsBadges(undefined, true, undefined)).toEqual([
      { tone: 'neutral', text: 'Not checked' },
    ])
    expect(termsBadges(undefined, false, 'unconfirmed')).toEqual([
      { tone: 'neutral', text: 'Not confirmed yet' },
    ])
    expect(termsBadges(undefined, false, undefined)).toBe('loading')
  })

  it('starts each broken term as a sentence, one badge per term', () => {
    expect(
      termsBadges(
        {
          kind: 'outside',
          breaches: ['TermBelowRange', 'AprBelowMinimum'],
          labels: ['term shorter than 30 days', 'APR below 6 %'],
        },
        false,
        undefined,
      ),
    ).toEqual([
      { tone: 'warning', text: 'Term shorter than 30 days' },
      { tone: 'warning', text: 'APR below 6 %' },
    ])
  })

  it('says the chain could not be read while esplora fails to give the creation a block', () => {
    expect(termsBadges(undefined, false, 'failed')).toEqual([
      { tone: 'neutral', text: 'Could not read the chain' },
    ])
  })

  it('shows the verdict once there is one, whatever else failed', () => {
    expect(termsBadges({ kind: 'within' }, true, 'failed')).toEqual([
      { tone: 'good', text: 'Within' },
    ])
  })
})
