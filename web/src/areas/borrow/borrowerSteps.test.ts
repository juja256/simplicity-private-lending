import { describe, expect, it } from 'vitest'

import { borrowerStep, borrowerTabs, phoneSwitch } from './borrowerSteps'

describe('borrowerSteps', () => {
  it('puts each borrower route on its step', () => {
    expect(
      ['/borrow', '/borrow/', '/borrow/lk1abc', '/borrow/loans', '/borrow/loans/ab12/repay'].map(
        borrowerStep,
      ),
    ).toEqual([0, 0, 1, 2, 2])
  })

  it('links Choose a lender and My loans, never Propose, and marks the step', () => {
    expect(borrowerTabs(1)).toEqual([
      { label: 'Choose a lender', to: '/borrow', current: false },
      { label: 'Propose', to: null, current: true },
      { label: 'My loans', to: '/borrow/loans', current: false },
    ])
    // My loans stays a link on Repay (step 2), back to the list
    expect(borrowerTabs(2)[2]).toEqual({ label: 'My loans', to: '/borrow/loans', current: true })
  })

  it('offers My loans on the first two steps and New loan on the third', () => {
    expect(phoneSwitch(0)).toEqual({ label: 'My loans', to: '/borrow/loans' })
    expect(phoneSwitch(1)).toEqual({ label: 'My loans', to: '/borrow/loans' })
    expect(phoneSwitch(2)).toEqual({ label: 'New loan', to: '/borrow' })
    expect(phoneSwitch(2, { choose: '/dev/borrow/lenders', loans: '/dev/borrow/loans' }).to).toBe(
      '/dev/borrow/lenders',
    )
  })
})
