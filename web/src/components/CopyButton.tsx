import type { ReactNode } from 'react'

import CheckIcon from '@/components/icons/CheckIcon'
import CopyIcon from '@/components/icons/CopyIcon'
import { UiButton, type UiButtonProps } from '@/components/ui/UiButton'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'

/**
 * For an icon button beside the text it copies: it takes that text's colour, and its hover and
 * press tints are made from it, so they show on any panel, light or dark. HeroUI's ghost takes the
 * page's ink instead, whose hover does not show on a quiet well in the dark theme.
 */
export const INHERIT_COLOUR =
  'shrink-0 [--button-fg:currentColor] [--button-bg-hover:color-mix(in_oklab,currentColor_12%,transparent)] [--button-bg-pressed:color-mix(in_oklab,currentColor_18%,transparent)]'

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
