import {
  Drawer,
  Modal,
  type ModalBackdropProps,
  type ModalContainerProps,
  type ModalProps,
} from '@heroui/react'
import { type ReactNode, useState } from 'react'

import { type DialogKind, dialogKind, PHONE_QUERY } from './dialogKind'

export interface UiModalProps extends ModalProps {
  /** The dialog's heading, and so its accessible name. */
  title?: ReactNode
  /** Beside the title and outside the dialog's name, such as a `StatusPill`. */
  titleAside?: ReactNode
  footer?: ReactNode
  trigger?: ReactNode
  /** The modal's width; a drawer spans the screen. */
  size?: ModalContainerProps['size']
  /** Where the modal sits; a drawer is at the bottom. */
  placement?: ModalContainerProps['placement']
  /**
   * Whether the backdrop, Escape and, in a drawer, a drag down close the dialog: false while a
   * transaction is signed or sent.
   */
  isDismissable?: ModalBackdropProps['isDismissable']
  showCloseButton?: boolean
  /** Classes for the modal's card, such as its width; a drawer spans the screen. */
  dialogClassName?: string
}

function isPhoneViewport(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches
}

/** The title, with what goes beside it in one row. */
function TitleRow({ heading, aside }: { heading: ReactNode; aside: ReactNode }) {
  if (!aside) return heading
  return (
    <div className='flex flex-wrap items-center gap-x-3 gap-y-1.5'>
      {heading}
      {aside}
    </div>
  )
}

// The close button is 44 px, 16 px from the edge: the header keeps clear of it.
const BESIDE_CLOSE = 'pr-12'

/**
 * A dialog: a centred modal, or on a phone a bottom drawer with a handle (spec 6.4), in the
 * Frosted look (`components.css`). The kind is chosen from the viewport as the dialog opens and
 * kept until it closes (`dialogKind`), so a rotation never unmounts a transaction being signed.
 * `isDismissable={false}` holds in both kinds: neither the backdrop, nor Escape, nor in a drawer a
 * drag down closes it.
 */
export function UiModal({
  title,
  titleAside,
  children,
  footer,
  trigger,
  size,
  placement = 'center',
  isDismissable = true,
  showCloseButton = true,
  dialogClassName,
  isOpen: isOpenProp,
  defaultOpen = false,
  onOpenChange,
  ...rootProps
}: UiModalProps) {
  // Open as the caller says or, with a trigger and no `isOpen`, as the trigger left it.
  const [ownOpen, setOwnOpen] = useState(defaultOpen)
  const isOpen = rootProps.state?.isOpen ?? isOpenProp ?? ownOpen
  const setOpen = (open: boolean) => {
    setOwnOpen(open)
    onOpenChange?.(open)
  }

  const [kind, setKind] = useState<DialogKind | null>(() =>
    dialogKind(null, isOpen, isPhoneViewport()),
  )
  // The kind last shown, which a closing dialog keeps through its exit animation.
  const [shownKind, setShownKind] = useState<DialogKind>(
    () => kind ?? (isPhoneViewport() ? 'drawer' : 'modal'),
  )
  // The viewport counts only as the dialog opens: from then on `dialogKind` keeps the kind.
  const isOpening = kind === null && isOpen
  const nextKind = dialogKind(kind, isOpen, isOpening && isPhoneViewport())
  if (nextKind !== kind) {
    setKind(nextKind)
    if (nextKind !== null) setShownKind(nextKind)
  }

  const hasHeader = Boolean(title) || Boolean(titleAside) || showCloseButton
  const overlay = { isDismissable, isKeyboardDismissDisabled: !isDismissable }

  if ((nextKind ?? shownKind) === 'drawer') {
    return (
      <Drawer.Root {...rootProps} isOpen={isOpen} onOpenChange={setOpen}>
        {trigger ? <Drawer.Trigger>{trigger}</Drawer.Trigger> : null}
        <Drawer.Backdrop {...overlay}>
          <Drawer.Content placement='bottom'>
            {/* Rounded 24 at the top, and clear of the home indicator at the bottom. */}
            <Drawer.Dialog className='rounded-t-3xl px-5 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]'>
              <Drawer.Handle className='pb-3' />
              {hasHeader ? (
                <Drawer.Header
                  className={`min-h-11 justify-center ${showCloseButton ? BESIDE_CLOSE : ''}`}
                >
                  <TitleRow
                    heading={title ? <Drawer.Heading>{title}</Drawer.Heading> : null}
                    aside={titleAside}
                  />
                  {/* Level with the header, below the handle. */}
                  {showCloseButton ? <Drawer.CloseTrigger className='top-6 right-4' /> : null}
                </Drawer.Header>
              ) : null}
              <Drawer.Body className='mt-5 px-1 pb-1'>{children}</Drawer.Body>
              {footer ? <Drawer.Footer className='mt-5 px-1 pb-1'>{footer}</Drawer.Footer> : null}
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
      </Drawer.Root>
    )
  }

  const width = !size && !dialogClassName ? 'max-w-120' : (dialogClassName ?? '')

  return (
    <Modal.Root {...rootProps} isOpen={isOpen} onOpenChange={setOpen}>
      {trigger ? <Modal.Trigger>{trigger}</Modal.Trigger> : null}
      <Modal.Backdrop {...overlay}>
        <Modal.Container size={size} placement={placement}>
          {/* 16 px at the top, so the header sits level with the close button. */}
          <Modal.Dialog className={`pt-4 ${width}`}>
            {hasHeader ? (
              <Modal.Header
                className={`min-h-11 justify-center ${showCloseButton ? BESIDE_CLOSE : ''}`}
              >
                <TitleRow
                  heading={title ? <Modal.Heading>{title}</Modal.Heading> : null}
                  aside={titleAside}
                />
                {showCloseButton ? <Modal.CloseTrigger /> : null}
              </Modal.Header>
            ) : null}
            <Modal.Body className='mt-5 px-1 pb-1'>{children}</Modal.Body>
            {footer ? <Modal.Footer className='mt-6 px-1 pb-1'>{footer}</Modal.Footer> : null}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal.Root>
  )
}
