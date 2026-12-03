import { UiButton } from '@/components/ui/UiButton'
import { UiModal } from '@/components/ui/UiModal'

interface RemoveFromDirectoryDialogProps {
  isOpen: boolean
  /** The removal is being signed and sent: the dialog cannot be dismissed. */
  isPending: boolean
  /** Signs and sends the removal. */
  onConfirm: () => void
  /** Keep listed, the close button, Escape or the backdrop. */
  onClose: () => void
}

/**
 * The confirmation before the lender's entry leaves the directory (spec 6.4): "Remove from
 * directory" on its title and its confirm button, as on the button that opened it, and "Keep
 * listed" to cancel.
 */
export default function RemoveFromDirectoryDialog({
  isOpen,
  isPending,
  onConfirm,
  onClose,
}: RemoveFromDirectoryDialogProps) {
  return (
    <UiModal
      isOpen={isOpen}
      onOpenChange={open => {
        if (!open && !isPending) onClose()
      }}
      isDismissable={!isPending}
      showCloseButton={!isPending}
      title='Remove from directory'
      footer={
        <div className='flex w-full flex-wrap justify-end gap-2'>
          <UiButton variant='tertiary' isDisabled={isPending} onPress={onClose}>
            Keep listed
          </UiButton>
          <UiButton
            variant='danger'
            isPending={isPending}
            loadingText='Signing…'
            onPress={onConfirm}
          >
            Remove from directory
          </UiButton>
        </div>
      }
    >
      <p className='text-ink-body'>
        Remove your entry? Borrowers will no longer see you in their list of lenders. Proposals and
        loans already made are not affected.
      </p>
    </UiModal>
  )
}
