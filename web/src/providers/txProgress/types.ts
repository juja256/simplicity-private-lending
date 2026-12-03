// Generic preserves literal step IDs for type-safe `advance()`
export interface TransactionStep<Id extends string = string> {
  id: Id
  title: string
  subtitle: string
}

export type TransactionSteps = readonly TransactionStep[]
export type AdvanceTxProgress<Steps extends TransactionSteps> = (
  stepId: Steps[number]['id'],
) => Promise<void>
export type StartTxProgress = <const Steps extends TransactionSteps>(
  steps: Steps,
) => AdvanceTxProgress<Steps>

export interface TxProgressContextValue {
  steps: TransactionSteps
  currentStepId: string | null
  errorMessage: string | null
  startTxProgress: StartTxProgress
  setTxProgressError: (error: unknown) => void
  /**
   * A private transaction is being built, signed or broadcast somewhere in the app, in a page or
   * in a dialog: the wallet menu then waits to disconnect.
   */
  txRunning: boolean
  /**
   * Marks a run as under way until the returned release is called, once: a form holds it while
   * its run is pending, and releases it when the run settles or the form unmounts.
   */
  holdTxRunning: () => () => void
}
