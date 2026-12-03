import { type MutationStatus, useMutation } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'

import type { OfferAction } from '@/components/modals/OfferActionShell'
import type { TransactionSummaryRow } from '@/components/TransactionModal'
import type { UiButtonProps } from '@/components/ui/UiButton'
import {
  PrivateBroadcastError,
  usePrivateTransaction,
} from '@/privateLending/hooks/usePrivateTransaction'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'
import { useTxProgress } from '@/providers/txProgress/useTxProgress'
import { ErrorHandler } from '@/utils/errorHandler'

import { privateTxAction } from './privateTxAction'

/** A private transaction, in a dialog (`PrivateTxShell`) or in a page (`PrivateTxPanel`). */
export interface PrivateTxCoreProps {
  label: string
  variant?: UiButtonProps['variant']
  eyebrow: string
  summary: TransactionSummaryRow[]
  disabled?: boolean
  /**
   * A transaction saved by an earlier attempt that no broadcast accepted: the form opens on
   * broadcasting it again, as saved. Read once, when the form mounts.
   */
  unsentTx?: PrivateTxRecord
  /**
   * Builds, signs, saves and broadcasts, through `usePrivateTransaction().run`, which fails with a
   * `PrivateBroadcastError` when it saved a transaction but did not broadcast it.
   */
  execute: () => Promise<{ txid: string }>
  /** Must resolve before a saved transaction is broadcast again, such as a check of the tip. */
  beforeBroadcast?: () => Promise<void>
  /**
   * Why the saved transaction can no longer be broadcast, from the tip the page shows, or null
   * while it can: the form then offers only to discard it. `beforeBroadcast` still checks a
   * fresh tip.
   */
  unsentBlockedNote?: string | null
  /** Shown under the details while nothing is unsent, such as why the action is disabled. */
  notice?: ReactNode
  /** What the transaction does, shown before it runs and while it waits to be broadcast again. */
  children: ReactNode
}

/** A transaction saved in this browser that no broadcast accepted, and why. */
export interface UnsentTx {
  txid: string
  message: string | null
}

export interface PrivateTxActionState {
  /** What the form's button does, or undefined when it offers only "Discard". */
  action: OfferAction | undefined
  unsent: UnsentTx | null
  /** A transaction is saved unsent, and can no longer be broadcast. */
  blocked: boolean
  /**
   * Discards the saved transaction. Resolves once it is discarded; when it is not, sets
   * `discardError` and rejects, so a caller closes only on success.
   */
  discard: () => Promise<void>
  discardError: string | null
  /** Returns both the run and the broadcast again to idle, as closing the dialog does. */
  reset: () => void
  /**
   * A transaction is being built, signed or broadcast, or broadcast again: the app's `txRunning`
   * holds meanwhile, so the wallet menu waits to disconnect.
   */
  isPending: boolean
}

/**
 * The state of a private transaction's form: on confirm `execute`; if the transaction was saved
 * but the check before its broadcast or the broadcast failed (a `PrivateBroadcastError`), the
 * form offers to broadcast it again (never to rebuild it) or to discard it.
 */
export function usePrivateTxAction({
  label,
  variant,
  eyebrow,
  summary,
  disabled,
  unsentTx,
  execute,
  beforeBroadcast,
  unsentBlockedNote = null,
}: PrivateTxCoreProps): PrivateTxActionState {
  const { retryBroadcast } = usePrivateTransaction()
  const { discardPrivateTx } = usePendingTransactions()
  const { holdTxRunning } = useTxProgress()
  const [discardError, setDiscardError] = useState<string | null>(null)

  const [unsent, setUnsent] = useState<UnsentTx | null>(() =>
    unsentTx ? { txid: unsentTx.txid, message: unsentTx.errorMessage ?? null } : null,
  )
  const keepUnsent = (error: Error) => {
    if (error instanceof PrivateBroadcastError) {
      setUnsent({ txid: error.txid, message: error.message })
    }
  }

  const run = useMutation({ mutationFn: execute, onError: keepUnsent })
  const retry = useMutation({
    mutationFn: (txid: string) => retryBroadcast(txid, beforeBroadcast),
    onError: keepUnsent,
  })

  // A failed check or broadcast returns to the form, which then offers to broadcast again, unless
  // the saved transaction can no longer be sent: then it offers only "Discard".
  const retryStatus: MutationStatus =
    retry.error instanceof PrivateBroadcastError ? 'idle' : retry.status
  const blocked = unsent !== null && unsentBlockedNote !== null
  const kind = privateTxAction({
    unsent,
    blockedNote: unsentBlockedNote,
    runStatus: run.status,
    retryStatus,
  })
  const action: OfferAction | undefined =
    kind === 'confirm'
      ? {
          label,
          variant,
          eyebrow,
          summary,
          status: run.status,
          disabled,
          txid: run.data?.txid,
          onConfirm: () => run.mutate(),
        }
      : // `broadcast-again` only ever comes with a saved transaction
        kind === 'broadcast-again' && unsent !== null
        ? {
            label: 'Broadcast again',
            eyebrow,
            summary,
            status: retryStatus,
            txid: retry.data,
            onConfirm: () => retry.mutate(unsent.txid),
          }
        : undefined

  const discard = async () => {
    if (unsent === null) return
    setDiscardError(null)
    try {
      await discardPrivateTx(unsent.txid)
    } catch (error) {
      setDiscardError(`It was not discarded: ${ErrorHandler.describe(error)}`)
      throw error
    }
  }

  const reset = () => {
    run.reset()
    retry.reset()
  }

  // Held from the build to the broadcast's answer, and released when the run settles or the form
  // unmounts: a run the form no longer shows must not keep the wallet.
  const isPending = run.isPending || retry.isPending
  useEffect(() => (isPending ? holdTxRunning() : undefined), [isPending, holdTxRunning])

  return {
    action,
    unsent,
    blocked,
    discard,
    discardError,
    reset,
    isPending,
  }
}
