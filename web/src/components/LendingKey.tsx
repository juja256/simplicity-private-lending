import { useId } from 'react'

import CopyButton from '@/components/CopyButton'
import CheckIcon from '@/components/icons/CheckIcon'
import CopyIcon from '@/components/icons/CopyIcon'
import { UiButton } from '@/components/ui/UiButton'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'
import { shortKeyText } from '@/privateLending/keyText'

interface LendingKeyProps {
  /** The key's `lk1` text, 61 characters. */
  keyText: string
  /** short: recognition only (`lk148wm6…dgp3x`); full: all 61 characters, wrapping anywhere. */
  form?: 'short' | 'full'
  /**
   * The key's directory name, from its verified entry only (`useDirectory().lookup`): the key
   * signed it, but whoever holds the key chose it, so it is not an identity. It is isolated in
   * `<bdi>` and always shown before the key.
   */
  name?: string | null
  /** icon (default): an icon button; labelled: a secondary "Copy key" button; none. */
  copy?: 'icon' | 'labelled' | 'none'
}

/** The icon button takes the key's colour, as HeroUI's ghost would take the page's ink instead. */
const INHERIT_COLOUR =
  'shrink-0 [--button-fg:currentColor] [--button-bg-hover:color-mix(in_oklab,currentColor_12%,transparent)] [--button-bg-pressed:color-mix(in_oklab,currentColor_18%,transparent)]'

/** "Copy key" with its label, for the page where sharing the key is the point. */
function LabelledCopyButton({ keyText, describedBy }: { keyText: string; describedBy: string }) {
  const [copied, copy] = useCopyToClipboard()
  return (
    <UiButton
      variant='secondary'
      className='shrink-0'
      aria-describedby={describedBy}
      onPress={() => copy(keyText)}
    >
      {copied ? <CheckIcon className='size-4' /> : <CopyIcon className='size-4' />}
      {copied ? 'Copied' : 'Copy key'}
    </UiButton>
  )
}

/**
 * A lending key as people recognize it (spec 5.2): its directory name, then its `lk1` text, with
 * a button that copies the whole text. The short form is for recognition only: anything that
 * checks a key compares all of it. Colours inherit, so the key reads on a night panel too.
 */
export default function LendingKey({
  keyText,
  form = 'short',
  name,
  copy = 'icon',
}: LendingKeyProps) {
  const id = useId()
  const nameId = `${id}-name`
  const keyId = `${id}-key`
  // A list of keys announces "Copy key" with whose key it is.
  const describedBy = name ? nameId : keyId

  return (
    <span className='inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5'>
      {name ? (
        <bdi id={nameId} className='text-muted max-w-64 truncate font-medium' title={name}>
          {name}
        </bdi>
      ) : null}
      <span className='inline-flex min-w-0 items-center gap-1'>
        {form === 'full' ? (
          <span id={keyId} className='min-w-0 font-mono [overflow-wrap:anywhere]'>
            {keyText}
          </span>
        ) : (
          <span id={keyId} className='font-mono whitespace-nowrap' title={keyText}>
            {shortKeyText(keyText)}
          </span>
        )}
        {copy === 'labelled' ? (
          <LabelledCopyButton keyText={keyText} describedBy={describedBy} />
        ) : copy === 'icon' ? (
          <CopyButton
            value={keyText}
            aria-label='Copy key'
            aria-describedby={describedBy}
            className={INHERIT_COLOUR}
          />
        ) : null}
      </span>
    </span>
  )
}
