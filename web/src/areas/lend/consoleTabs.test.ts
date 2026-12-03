import { describe, expect, it } from 'vitest'

import { consoleTabs } from './consoleTabs'

describe('consoleTabs', () => {
  it('names the three sections, Proposals with the count of proposals that wait', () => {
    expect(consoleTabs(3).map(({ to, label, count }) => [to, label, count])).toEqual([
      ['/lend/proposals', 'Proposals', 3],
      ['/lend/loans', 'Loan book', undefined],
      ['/lend/profile', 'Profile and terms', undefined],
    ])
  })

  it('shows no count while the scan has not answered, or when none wait', () => {
    expect(consoleTabs(undefined)[0].count).toBeUndefined()
    expect(consoleTabs(0)[0].count).toBeUndefined()
  })
})
