import { describe, expect, it } from 'vitest'

import { STAGE_NAMES } from './env'
import { stageOfRecord, stagesToRun } from './plan'

const DEFAULTS = [
  'wallets',
  'create',
  'accept',
  'claim-principal',
  'repay-partial',
  'repay',
  'claim-repayment',
  'cancel',
  'liquidate',
  'scan',
  'directory',
]

describe('stagesToRun', () => {
  it('runs the stage of an unfinished record first on a plain resume', () => {
    expect(stagesToRun([], DEFAULTS, 'liquidate-accept')).toEqual([
      'liquidate',
      'wallets',
      'create',
      'accept',
      'claim-principal',
      'repay-partial',
      'repay',
      'claim-repayment',
      'cancel',
      'scan',
      'directory',
    ])
  })

  it('runs every stage in order when no record is unfinished', () => {
    expect(stagesToRun([], DEFAULTS, undefined)).toEqual(DEFAULTS)
  })

  it('runs named stages as named, unfinished record or not', () => {
    expect(stagesToRun(['liquidate', 'scan'], DEFAULTS, 'liquidate-accept')).toEqual([
      'liquidate',
      'scan',
    ])
    expect(stagesToRun(['wallets'], DEFAULTS, 'liquidate-accept')).toEqual(['wallets'])
  })
})

describe('stageOfRecord', () => {
  it('gives each record the stage that builds it', () => {
    expect(stageOfRecord('repay-partial-1')).toBe('repay-partial')
    expect(stageOfRecord('claim-installment-1')).toBe('repay-partial')
    expect(stageOfRecord('repay-partial-2')).toBe('repay-partial')
    expect(stageOfRecord('cancel-create')).toBe('cancel')
    expect(stageOfRecord('liquidate-create')).toBe('liquidate')
    expect(stageOfRecord('liquidate-accept')).toBe('liquidate')
    expect(stageOfRecord('create')).toBe('create')
  })

  it('maps every record to a stage that runs unnamed, or one that runs on request', () => {
    for (const record of STAGE_NAMES) {
      expect([...DEFAULTS, 'short-proposal']).toContain(stageOfRecord(record))
    }
  })
})
