import Notice from '@/components/Notice'
import { UiButton } from '@/components/ui/UiButton'

import type { UnsentTx } from './usePrivateTxAction'

interface UnsentNoticeProps {
  unsent: UnsentTx
  /** Why the saved transaction can no longer be broadcast, or null while it can. */
  blockedNote: string | null
  discardError: string | null
  onDiscard: () => void
}

/**
 * A transaction signed and saved in this browser that no broadcast accepted: why, what
 * broadcasting it again does, or why it can only be discarded, and "Discard".
 */
export default function UnsentNotice({
  unsent,
  blockedNote,
  discardError,
  onDiscard,
}: UnsentNoticeProps) {
  return (
    <Notice role='alert' className='flex flex-col gap-2'>
      <p>
        The transaction was signed and saved in this browser, but it was not broadcast
        {unsent.message ? `: ${unsent.message}` : '.'}
      </p>
      {blockedNote !== null ? (
        <p>{blockedNote} It can only be discarded.</p>
      ) : (
        <p>
          Broadcasting again sends the same transaction. Discard it only if it can no longer be
          mined, for example because its coins were spent since.
        </p>
      )}
      <UiButton className='self-start' variant='ghost' size='sm' onPress={onDiscard}>
        Discard
      </UiButton>
      {discardError && <p>{discardError}</p>}
    </Notice>
  )
}
