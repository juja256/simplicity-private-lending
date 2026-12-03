import CopyButton from '@/components/CopyButton'
import CheckIcon from '@/components/icons/CheckIcon'
import CopyIcon from '@/components/icons/CopyIcon'
import { UiButton } from '@/components/ui/UiButton'
import { useCopyToClipboard } from '@/hooks/useCopyToClipboard'
import { shortKeyText } from '@/privateLending/keyText'

interface LendingKeyTextProps {
  /** The key's `lk1` text, 61 characters. */
  keyText: string
  /**
   * The key's directory name, from its verified entry only (`useDirectory().lookup`): the key
   * signed it, but whoever holds the key chose it, so it is not an identity. It is isolated in
   * `<bdi>` and always shown next to the key.
   */
  name?: string | null
  /** All 61 characters, breaking anywhere, instead of the short form. */
  full?: boolean
  /** `lg` also labels the copy button "Copy key"; `sm` keeps it an icon. */
  size?: 'sm' | 'lg'
}

/** "Copy key" with its label, for the page where sharing the key is the point. */
function LabelledCopyButton({ keyText }: { keyText: string }) {
  const [copied, copy] = useCopyToClipboard()
  return (
    <UiButton variant='secondary' size='sm' className='shrink-0' onPress={() => copy(keyText)}>
      {copied ? <CheckIcon className='size-4' /> : <CopyIcon className='size-4' />}
      {copied ? 'Copied' : 'Copy key'}
    </UiButton>
  )
}

/**
 * A lending key as people recognize it: its directory name, then its `lk1` text, short unless
 * `full`, with a button that copies the whole text. The short form is for recognition only:
 * anything that checks a key compares all of it.
 */
export default function LendingKeyText({
  keyText,
  name,
  full = false,
  size = 'sm',
}: LendingKeyTextProps) {
  return (
    <span
      className={`inline-flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 ${
        size === 'lg' ? 'text-base' : 'text-sm'
      }`}
    >
      {name ? (
        <bdi className='text-foreground max-w-64 truncate font-medium' title={name}>
          {name}
        </bdi>
      ) : null}
      <span className='inline-flex min-w-0 items-center gap-1'>
        <span
          className={`font-mono ${full ? 'min-w-0 break-all' : 'whitespace-nowrap'} ${
            size === 'lg' ? 'text-foreground text-base' : 'text-muted text-xs'
          }`}
          title={keyText}
        >
          {full ? keyText : shortKeyText(keyText)}
        </span>
        {size === 'lg' ? (
          <LabelledCopyButton keyText={keyText} />
        ) : (
          <CopyButton value={keyText} aria-label='Copy key' className='shrink-0' />
        )}
      </span>
    </span>
  )
}
