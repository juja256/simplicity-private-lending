import type { ReactNode } from 'react'

import OfferActionShell from '@/components/modals/OfferActionShell'
import UnsentNotice from '@/components/tx/UnsentNotice'
import { type PrivateTxCoreProps, usePrivateTxAction } from '@/components/tx/usePrivateTxAction'

export interface PrivateTxShellProps extends PrivateTxCoreProps {
  isOpen: boolean
  title: string
  chip: ReactNode
  onClose: () => void
  /** Called on closing after a broadcast went through. */
  onSuccess?: () => void
  /** Under the transaction's status once its broadcast went through, such as what happens next. */
  doneNote?: ReactNode
  /**
   * False while there is nothing to confirm, such as a split the wallet's coins cannot make: the
   * form then offers no button, and its children say why. A saved transaction is still offered to
   * broadcast again.
   */
  canConfirm?: boolean
}

/**
 * A private transaction in a modal: its details, then on confirm `execute`, with the stepper of
 * `OfferActionShell`. If the transaction was saved but the check before its broadcast or the
 * broadcast failed (a `PrivateBroadcastError`), the modal offers to broadcast it again (never to
 * rebuild it) or to discard it (`usePrivateTxAction`).
 */
export default function PrivateTxShell({
  isOpen,
  title,
  chip,
  onClose,
  onSuccess,
  doneNote,
  canConfirm = true,
  ...core
}: PrivateTxShellProps) {
  const { action, unsent, discard, discardError, reset } = usePrivateTxAction(core)
  const offered = canConfirm || unsent !== null || action?.status !== 'idle' ? action : undefined

  const close = () => {
    reset()
    onClose()
  }

  return (
    <OfferActionShell
      isOpen={isOpen}
      title={title}
      chip={chip}
      action={offered}
      onClose={close}
      onSuccess={onSuccess}
      doneNote={doneNote}
    >
      <div className='flex flex-col gap-4'>
        {core.children}
        {unsent !== null ? (
          <UnsentNotice
            unsent={unsent}
            blockedNote={core.unsentBlockedNote ?? null}
            discardError={discardError}
            // A failure shows as `discardError`, and the modal stays open.
            onDiscard={() => discard().then(close, () => undefined)}
          />
        ) : (
          core.notice
        )}
      </div>
    </OfferActionShell>
  )
}
