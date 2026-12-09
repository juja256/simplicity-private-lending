import { describe, expect, it } from 'vitest'

import { getStandardTransactionSteps, transactionStatusTitle } from './transactionSteps'

describe('getStandardTransactionSteps', () => {
  it('names each step in sentence case, as the rest of the app writes', () => {
    // F12: the steps were in Title Case ("Constructing Transaction").
    expect(getStandardTransactionSteps(null).map(step => step.title)).toEqual([
      'Constructing transaction',
      'Signing transaction',
      'Finalizing transaction',
      'Broadcasting transaction',
    ])
  })

  it('names the signing step after the signer', () => {
    expect(getStandardTransactionSteps('jade')[1].title).toBe('Sign on Jade')
    expect(getStandardTransactionSteps('humid')[1].title).toBe('Sign in Humid')
  })
})

describe('transactionStatusTitle', () => {
  it('says where the transaction is, in sentence case', () => {
    expect(transactionStatusTitle('pending', false)).toBe('Processing transaction…')
    expect(transactionStatusTitle('idle', false)).toBe('Transaction pending…')
    expect(transactionStatusTitle('error', false)).toBe('Transaction failed')
    expect(transactionStatusTitle('success', false)).toBe('Transaction pending…')
    expect(transactionStatusTitle('success', true)).toBe('Transaction complete')
  })
})
