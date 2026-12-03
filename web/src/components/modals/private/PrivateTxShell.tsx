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
  ...core
}: PrivateTxShellProps) {
  const { action, unsent, discard, discardError, reset } = usePrivateTxAction(core)

  const close = () => {
    reset()
    onClose()
  }

  return (
    <OfferActionShell
      isOpen={isOpen}
      title={title}
      chip={chip}
      action={action}
      onClose={close}
      onSuccess={onSuccess}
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
