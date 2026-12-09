import type { MutationStatus } from '@tanstack/react-query'

import type { TransactionStep } from '@/providers/txProgress/types'
import type { WalletSignerType } from '@/providers/wallet/types'

const STANDARD_STAGE_ORDER = ['constructing', 'signing', 'finalizing', 'broadcasting'] as const

type StandardStage = (typeof STANDARD_STAGE_ORDER)[number]

function getStageLabel(
  stage: StandardStage,
  signerType: WalletSignerType | null,
): { title: string; subtitle: string } {
  switch (stage) {
    case 'constructing':
      return { title: 'Constructing transaction', subtitle: 'Building inputs and outputs' }
    case 'signing':
      if (signerType === 'jade') {
        return { title: 'Sign on Jade', subtitle: 'Confirm the transaction on your device' }
      }
      if (signerType === 'humid') {
        return { title: 'Sign in Humid', subtitle: 'Confirm the transaction in the extension' }
      }
      return { title: 'Signing transaction', subtitle: 'Authorizing with your wallet' }
    case 'finalizing':
      return { title: 'Finalizing transaction', subtitle: 'Putting on the finishing touches' }
    case 'broadcasting':
      return { title: 'Broadcasting transaction', subtitle: 'Submitting to the network' }
  }
}

/** Standard constructing→signing→finalizing→broadcasting steps every flow uses today. */
export function getStandardTransactionSteps(
  signerType: WalletSignerType | null,
): TransactionStep<StandardStage>[] {
  return STANDARD_STAGE_ORDER.map(stage => ({ id: stage, ...getStageLabel(stage, signerType) }))
}

/**
 * The title of a transaction's dialog or panel: where its run is, in sentence case as the rest of
 * the app writes. `isComplete` once the broadcast transaction is final.
 */
export function transactionStatusTitle(status: MutationStatus, isComplete: boolean): string {
  if (isComplete) return 'Transaction complete'
  if (status === 'error') return 'Transaction failed'
  return status === 'pending' ? 'Processing transaction…' : 'Transaction pending…'
}
