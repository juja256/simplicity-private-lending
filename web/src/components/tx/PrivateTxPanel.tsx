import { type ReactNode, useEffect, useState } from 'react'
import { useBlocker } from 'react-router-dom'

import Notice from '@/components/Notice'
import { TransactionBody, TransactionStatusTitle } from '@/components/TransactionModal'
import { UiButton } from '@/components/ui/UiButton'
import { useTxStatus } from '@/hooks/useTxStatus'

import UnsentNotice from './UnsentNotice'
import { type PrivateTxCoreProps, usePrivateTxAction } from './usePrivateTxAction'

export interface PrivateTxPanelProps extends PrivateTxCoreProps {
  /**
   * The panel's heading, such as the `h2` that names its region: shown as given, in every state,
   * so the region keeps its name while the transaction runs.
   */
  heading: ReactNode
  /** Called on "Done" once the broadcast went through, and once a saved transaction is discarded. */
  onDone: () => void
}

/**
 * A private transaction in a page, as `PrivateTxShell` runs one in a dialog: the heading, then
 * the form (the details, the notice or the saved transaction's, and the action), or, once
 * confirmed, the transaction's status with its stepper. A failed run returns to the form on
 * "Close", as closing the dialog does. While the transaction is built, signed or broadcast,
 * navigating to another page in the app waits, as does the wallet menu's Disconnect
 * (`usePrivateTxAction`): the run cannot be cancelled. A reload loses nothing: once signed, the
 * transaction is saved in this browser before it is broadcast.
 */
export default function PrivateTxPanel({ heading, onDone, ...core }: PrivateTxPanelProps) {
  const { action, unsent, discard, discardError, reset, isPending } = usePrivateTxAction(core)
  const isTxActive = action !== undefined && action.status !== 'idle'
  const status = action?.status ?? 'idle'
  const {
    status: txStatus,
    confirmations,
    isComplete,
  } = useTxStatus(action?.status === 'success' ? action.txid : null)

  // Set when an in-app navigation was held back; shown while the run lasts.
  const [heldBack, setHeldBack] = useState(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    const away =
      currentLocation.pathname !== nextLocation.pathname ||
      currentLocation.search !== nextLocation.search ||
      currentLocation.hash !== nextLocation.hash
    if (!isPending || !away) return false
    setHeldBack(true)
    return true
  })
  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  return (
    <div className='flex flex-col gap-5'>
      {heading}
      <div key={isTxActive ? 'tx' : 'form'} className='animate-modal-view-in flex flex-col gap-4'>
        {isTxActive ? (
          <>
            <div role='status' className='font-semibold'>
              <TransactionStatusTitle
                status={status}
                eyebrow={action.eyebrow}
                isComplete={isComplete}
              />
            </div>
            <TransactionBody
              status={status}
              summary={action.summary}
              txid={action.txid}
              txStatus={txStatus}
              confirmations={confirmations}
            />
            {heldBack && isPending && (
              <Notice role='alert'>
                Wait until the transaction is signed and broadcast. Once signed, it is saved in this
                browser.
              </Notice>
            )}
            {status === 'success' ? (
              <UiButton className='w-full' variant='primary' onPress={onDone}>
                Done
              </UiButton>
            ) : (
              status === 'error' && (
                <UiButton className='w-full' variant='primary' onPress={reset}>
                  Close
                </UiButton>
              )
            )}
          </>
        ) : (
          <>
            {core.children}
            {unsent !== null ? (
              <UnsentNotice
                unsent={unsent}
                blockedNote={core.unsentBlockedNote ?? null}
                discardError={discardError}
                // A failure shows as `discardError`, and the panel stays.
                onDiscard={() => discard().then(onDone, () => undefined)}
              />
            ) : (
              core.notice
            )}
            {action && (
              <UiButton
                className='w-full'
                variant={action.variant ?? 'primary'}
                isDisabled={action.disabled}
                onPress={() => {
                  setHeldBack(false)
                  action.onConfirm()
                }}
              >
                {action.label}
              </UiButton>
            )}
          </>
        )}
      </div>
    </div>
  )
}
