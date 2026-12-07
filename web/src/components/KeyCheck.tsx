import { useId } from 'react'

import CheckIcon from '@/components/icons/CheckIcon'
import { UiButton } from '@/components/ui/UiButton'
import type { KeyCheckEvent, KeyCheckInput, KeyCheckView } from '@/privateLending/keyCheck'

interface KeyCheckProps {
  /** The name the directory entry carries: its owner chose it, so it is shown in `<bdi>`. */
  lenderName: string
  input: KeyCheckInput
  view: KeyCheckView
  onInput: (event: KeyCheckEvent) => void
  /** Opens a proposal to the key that was pasted, by its `lk1` text. */
  onProposeToPasted: (keyText: string) => void
}

/**
 * The paste field before a proposal to a lender found in the directory (spec 5.4): the borrower
 * pastes the key the lender gave them, and the field says whether it is the directory's key.
 * `useKeyCheck` gives `input`, `view` and `onInput`; `view.sendTo` says where a proposal may go.
 */
export default function KeyCheck({
  lenderName,
  input,
  view,
  onInput,
  onProposeToPasted,
}: KeyCheckProps) {
  const id = useId()
  const inputId = `${id}-input`
  const messageId = `${id}-message`
  // A long name with no spaces wraps rather than widening the page.
  const name = <bdi className='wrap-anywhere'>{lenderName}</bdi>

  return (
    <section className='surface-night flex flex-col gap-2.5 rounded-3xl p-[22px]'>
      <label htmlFor={inputId} className='font-semibold'>
        Paste the key {name} gave you
      </label>
      <input
        id={inputId}
        value={input.value}
        onChange={event => onInput({ type: 'input', value: event.target.value })}
        spellCheck={false}
        autoComplete='off'
        autoCapitalize='none'
        aria-describedby={messageId}
        className='text-on-night min-h-[52px] rounded-2xl bg-white/10 px-4 font-mono text-[15px]'
      />

      <div id={messageId} aria-live='polite'>
        {view.state === 'match' ? (
          <p className='text-on-night-accent flex items-center gap-2'>
            <CheckIcon className='size-4 shrink-0' />
            <span>Matches {name}&apos;s key in the directory.</span>
          </p>
        ) : view.state === 'empty' ? (
          <p className='warning-box rounded-xl p-3'>
            <strong>You haven&apos;t checked this key.</strong> Anyone can publish the name {name}.
            If this isn&apos;t {name}&apos;s key, someone else will read your proposal and could
            accept it.
          </p>
        ) : view.state === 'different' ? (
          <p className='warning-box rounded-xl p-3'>
            <strong>This is a different key.</strong> The directory&apos;s {name} uses another key.
            Don&apos;t send this proposal to it.
          </p>
        ) : view.state === 'invalid' ? (
          <p className='warning-box rounded-xl p-3'>
            <strong>This isn&apos;t a valid lending key:</strong> a character is probably wrong.
            Copy it again from {name}&apos;s message.
          </p>
        ) : (
          <p className='warning-box rounded-xl p-3'>
            <strong>This is your own key.</strong> You can&apos;t propose a loan to yourself.
          </p>
        )}
      </div>

      {view.state === 'empty' && (
        <label className='flex min-h-11 cursor-pointer items-center gap-3'>
          <input
            type='checkbox'
            checked={view.sendTo !== null}
            onChange={event => onInput({ type: 'sendAnyway', checked: event.target.checked })}
            className='size-5 shrink-0'
          />
          Send to the directory&apos;s key anyway
        </label>
      )}
      {view.state === 'different' && (
        <UiButton
          variant='secondary'
          className='self-start'
          onPress={() => onProposeToPasted(view.pastedKeyText)}
        >
          Propose to the key you pasted instead
        </UiButton>
      )}
    </section>
  )
}
