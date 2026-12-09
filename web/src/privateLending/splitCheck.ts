// The coin split's check before signing: the transaction pays only the wallet, apart from its fee.
// Pure, over the outputs as the built PSET holds them, so the rule is tested without a wallet.

/** One output of a built split, as its PSET holds it: blinded outputs keep their explicit values. */
export interface SplitOutputFact {
  /** The script pubkey, hex; empty for the fee. */
  scriptHex: string
  asset: string
  amount: bigint
  isFee: boolean
  /**
   * Whether the output carries its blind value proof and its blind asset proof, with which a
   * hardware wallet checks a blinded output against its explicit amount and asset.
   */
  blindProofs: boolean
}

/**
 * Throws unless every output of the split but the fee pays one of `ownScripts`, the addresses the
 * split derived, with its blind proofs, and every output, the fee included, is of `policyAsset`;
 * and unless the outputs to the wallet and the fee together hold exactly `inputsTotal`, the wallet
 * coins the split spends, so that the only value leaving the wallet is the fee.
 */
export function checkSplitOutputs(
  outputs: SplitOutputFact[],
  ownScripts: ReadonlySet<string>,
  inputsTotal: bigint,
  policyAsset: string,
): void {
  let ownTotal = 0n
  let feeTotal = 0n
  for (const output of outputs) {
    if (output.asset !== policyAsset || (!output.isFee && !ownScripts.has(output.scriptHex))) {
      throw new Error('The split pays an address outside your wallet.')
    }
    if (output.isFee) feeTotal += output.amount
    else ownTotal += output.amount
  }
  outputs.forEach((output, index) => {
    if (!output.isFee && !output.blindProofs) {
      throw new Error(`The split's output ${index} lacks its blind value or asset proof.`)
    }
  })
  if (ownTotal + feeTotal > inputsTotal) {
    throw new Error('The split pays out more than the coins it spends.')
  }
  if (ownTotal + feeTotal < inputsTotal) {
    throw new Error('The split sends more than its fee out of your wallet.')
  }
}
