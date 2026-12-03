import type { ReactNode } from 'react'

import CheckIcon from '@/components/icons/CheckIcon'
import CopyIcon from '@/components/icons/CopyIcon'
import { UiButton, type UiButtonProps } from '@/components/ui/UiButton'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'

interface CopyButtonProps extends UiButtonProps {
  value: string
  /** Text beside the icon, such as "Copy key"; without it the button is the icon alone. */
  label?: ReactNode
  /** What a screen reader hears once the value is copied. */
  copiedText?: string
}

/**
 * Copies `value`. The icon turns to a check for a moment, and a status region announces
 * `copiedText`, so the copy is heard as well as seen.
 */
export default function CopyButton({
  value,
  label,
  copiedText = 'Copied',
  variant = 'ghost',
  size = 'sm',
  isIconOnly = label === undefined,
  'aria-label': ariaLabel = label === undefined ? 'Copy' : undefined,
  ...props
}: CopyButtonProps) {
  const [copied, copy] = useCopyToClipboard()

  return (
    <>
      <UiButton
        variant={variant}
        isIconOnly={isIconOnly}
        size={size}
        aria-label={ariaLabel}
        {...props}
        onPress={() => copy(value)}
      >
        {copied ? <CheckIcon className='size-4' /> : <CopyIcon className='size-4' />}
        {label}
      </UiButton>
      <span role='status' className='sr-only'>
        {copied ? copiedText : ''}
      </span>
    </>
  )
}
