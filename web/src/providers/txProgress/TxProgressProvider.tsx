import { useCallback, useMemo, useRef, useState } from 'react'

import { delay } from '@/utils/async'
import { ErrorHandler } from '@/utils/errorHandler'

import { TxProgressContext } from './TxProgressContext'
import type { StartTxProgress, TransactionSteps } from './types'

// Software signers (seed) sign synchronously, so steps can otherwise flash by
// in a few ms. Hold each step on screen at least this long so the stepper reads.
const MIN_STAGE_DURATION_MS = 2000

export function TxProgressProvider({ children }: { children: React.ReactNode }) {
  const [steps, setSteps] = useState<TransactionSteps>([])
  const [currentStepId, setCurrentStepId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const lastChangeAtRef = useRef(0)
  // A count, not a flag: two forms' runs, or StrictMode's second effect, release only their own.
  const [runningCount, setRunningCount] = useState(0)

  const advance = useCallback(async (stepId: string) => {
    const elapsed = Date.now() - lastChangeAtRef.current
    if (elapsed < MIN_STAGE_DURATION_MS) {
      await delay(MIN_STAGE_DURATION_MS - elapsed)
    }
    lastChangeAtRef.current = Date.now()
    setCurrentStepId(stepId)
  }, [])

  const startTxProgress = useCallback<StartTxProgress>(
    newSteps => {
      setErrorMessage(null)
      setSteps(newSteps)
      setCurrentStepId(newSteps[0]?.id ?? null)
      lastChangeAtRef.current = Date.now()

      return stepId => advance(stepId)
    },
    [advance],
  )

  const setTxProgressError = useCallback((error: unknown) => {
    setErrorMessage(ErrorHandler.describe(error))
  }, [])

  const holdTxRunning = useCallback(() => {
    setRunningCount(count => count + 1)
    let released = false
    return () => {
      if (released) return
      released = true
      setRunningCount(count => count - 1)
    }
  }, [])

  const txRunning = runningCount > 0
  const value = useMemo(
    () => ({
      steps,
      currentStepId,
      errorMessage,
      startTxProgress,
      setTxProgressError,
      txRunning,
      holdTxRunning,
    }),
    [
      steps,
      currentStepId,
      errorMessage,
      startTxProgress,
      setTxProgressError,
      txRunning,
      holdTxRunning,
    ],
  )

  return <TxProgressContext.Provider value={value}>{children}</TxProgressContext.Provider>
}
