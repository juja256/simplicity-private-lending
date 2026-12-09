import { describe, expect, it } from 'vitest'

import { checkSplitOutputs, type SplitOutputFact } from './splitCheck'

const POLICY = 'aa'.repeat(32)
const OTHER_ASSET = 'bb'.repeat(32)
/** The five new change scripts a split derives. */
const OWN = ['01', '02', '03', '04', '05'].map(byte => '0014' + byte.repeat(20))
const OWN_SCRIPTS: ReadonlySet<string> = new Set(OWN)
const STRANGER = '0014' + 'ee'.repeat(20)
const FEE = 300n
const REMAINDER = 50_000n
const INPUTS_TOTAL = 4n * 2_000n + REMAINDER + FEE

function own(scriptHex: string, amount: bigint): SplitOutputFact {
  return { scriptHex, asset: POLICY, amount, isFee: false, blindProofs: true }
}

const FEE_OUTPUT: SplitOutputFact = {
  scriptHex: '',
  asset: POLICY,
  amount: FEE,
  isFee: true,
  blindProofs: false,
}

/** The four small coins and the remainder, each to its own new address, then the fee. */
const SPLIT: SplitOutputFact[] = [
  ...OWN.slice(0, 4).map(script => own(script, 2_000n)),
  own(OWN[4], REMAINDER),
  FEE_OUTPUT,
]

describe('checkSplitOutputs', () => {
  it('passes five outputs to the wallet and a fee that balance the inputs', () => {
    expect(() => checkSplitOutputs(SPLIT, OWN_SCRIPTS, INPUTS_TOTAL, POLICY)).not.toThrow()
  })

  it('refuses an output to a script outside the wallet', () => {
    const outputs = [...SPLIT.slice(0, -1), own(STRANGER, 1_000n), FEE_OUTPUT]
    expect(() => checkSplitOutputs(outputs, OWN_SCRIPTS, INPUTS_TOTAL + 1_000n, POLICY)).toThrow(
      'The split pays an address outside your wallet.',
    )
  })

  it('refuses when the outputs and the fee hold less than the inputs', () => {
    expect(() => checkSplitOutputs(SPLIT, OWN_SCRIPTS, INPUTS_TOTAL + 1n, POLICY)).toThrow(
      'The split sends more than its fee out of your wallet.',
    )
  })

  it('refuses outputs and a fee that hold more than the inputs, with its own message', () => {
    expect(() => checkSplitOutputs(SPLIT, OWN_SCRIPTS, INPUTS_TOTAL - 1n, POLICY)).toThrow(
      'The split pays out more than the coins it spends.',
    )
  })

  it('refuses an output to the wallet without its blind value and asset proofs', () => {
    for (const index of [0, 4]) {
      const outputs = SPLIT.map((output, at) =>
        at === index ? { ...output, blindProofs: false } : output,
      )
      expect(() => checkSplitOutputs(outputs, OWN_SCRIPTS, INPUTS_TOTAL, POLICY)).toThrow(
        `The split's output ${index} lacks its blind value or asset proof.`,
      )
    }
  })

  it('refuses an output of another asset, even to the wallet', () => {
    const outputs = [...SPLIT.slice(0, -1), { ...own(OWN[0], 1n), asset: OTHER_ASSET }, FEE_OUTPUT]
    expect(() => checkSplitOutputs(outputs, OWN_SCRIPTS, INPUTS_TOTAL, POLICY)).toThrow(
      'The split pays an address outside your wallet.',
    )
  })
})
