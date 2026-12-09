// Choose a lender as the canvas draws it (`Borrow-Lenders`, `Borrow-D-Lenders`): the field for a
// key the lender gave the borrower (path 2 of spec 5.4), then the directory (Public) as cards that
// open path 1. The view takes its data as props and reads no provider, so the dev fixtures
// (`/dev/borrow/lenders`) render it as the page does.
import { buttonVariants, FieldError, Input, Label, Skeleton, TextField } from '@heroui/react'
import { type FormEvent, type ReactNode, useId } from 'react'
import { Link } from 'react-router-dom'

import LenderCard from '@/components/LenderCard'
import Notice from '@/components/Notice'
import PrivacyTag from '@/components/PrivacyTag'
import { UiButton } from '@/components/ui/UiButton'
import UnitText from '@/components/UnitText'
import { borrowLenderPath } from '@/constants/routes'
import type { PairTermsInput, TermsPair } from '@/privateLending/lenderTerms'

import BorrowerTitle from './BorrowerTitle'
import { directoryCount, emptyDirectoryText } from './chooseLender'

const SECTION_TITLE = 'font-display text-section font-semibold'

/** A lender in the directory, as its card shows it. */
export interface DirectoryLenderView {
  /** Chosen by whoever holds the key. */
  name: string
  /** The key's `lk1` text, which also tells the cards apart. */
  keyText: string
  /** The verified terms for the pair. */
  terms: PairTermsInput
  /** When the terms were published, such as "3 hours ago", or "at an unknown time". */
  published: string
}

/** The directory under the paste field. */
export type DirectoryView =
  | { kind: 'loading' }
  /** `alert` says what failed, with Try again where it helps. */
  | { kind: 'failed'; alert: ReactNode }
  /**
   * `hiddenCount` counts the other entries, which did not verify; `ownLeftOut` says the wallet's
   * own entry would have been listed.
   */
  | {
      kind: 'listed'
      lenders: DirectoryLenderView[]
      hiddenCount: number
      ownLeftOut: boolean
    }

export interface ChooseLenderViewProps {
  /** Why the proposal page sent the borrower back here, if it did. */
  note?: string
  /** What the paste field holds. */
  keyValue: string
  onKeyChange: (value: string) => void
  /** Continue, or Enter in the field. */
  onContinue: () => void
  /** Why Continue did not go on, shown under the field. */
  keyError: string | null
  /** False while the app's loan rules load: no key can be checked before. */
  canContinue: boolean
  directory: DirectoryView
  pair: TermsPair
}

interface PasteKeyProps {
  value: string
  onChange: (value: string) => void
  onContinue: () => void
  error: string | null
  canContinue: boolean
}

/**
 * "Have a key from your lender?": the field and Continue, which opens a proposal to the key pasted,
 * whether or not it is in the directory. From 1024 px the heading and the note sit on the left
 * and the field on the right, as the canvas draws them.
 */
function PasteKey({ value, onChange, onContinue, error, canContinue }: PasteKeyProps) {
  const headingId = useId()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (canContinue) onContinue()
  }

  return (
    <section
      aria-labelledby={headingId}
      className='bg-surface grid gap-x-8 gap-y-3 rounded-3xl p-5 sm:p-7 lg:grid-cols-2 lg:items-center'
    >
      <h2 id={headingId} className={`${SECTION_TITLE} lg:self-end`}>
        Have a key from your lender?
      </h2>
      <form onSubmit={submit} className='lg:col-start-2 lg:row-span-2 lg:row-start-1'>
        <TextField
          value={value}
          onChange={onChange}
          isInvalid={error !== null}
          validationBehavior='aria'
          className='flex flex-col gap-1.5'
        >
          <Label>Your lender&apos;s key</Label>
          {/* The error under the field itself, also where Continue drops under it on a phone. */}
          <div className='flex flex-col gap-2 sm:flex-row sm:items-start'>
            <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
              <Input
                placeholder='Paste it here: lk1…'
                spellCheck={false}
                autoComplete='off'
                autoCapitalize='none'
                className='min-h-12 font-mono'
              />
              <FieldError>{error}</FieldError>
            </div>
            <UiButton
              type='submit'
              variant='primary'
              isDisabled={!canContinue}
              className='min-h-11 w-full sm:min-h-12 sm:w-auto'
            >
              Continue
            </UiButton>
          </div>
        </TextField>
      </form>
      <p className='text-muted text-sm lg:self-start'>
        You can propose to it directly, whether or not it&apos;s in the directory. Names in the list
        below are chosen by whoever owns each key.
      </p>
    </section>
  )
}

/** One column on a phone, two from 640 px, three from 1024 px. */
const CARD_GRID = 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3'

/** Three cards' outlines while the directory loads. */
function DirectorySkeleton() {
  return (
    <>
      <ul className={CARD_GRID} aria-hidden='true'>
        {[0, 1, 2].map(index => (
          <li key={index} className='bg-surface flex flex-col gap-3 rounded-[1.25rem] p-[18px]'>
            <Skeleton className='h-7 w-3/5 rounded' />
            <Skeleton className='h-4 w-2/5 rounded' />
            <Skeleton className='h-24 w-full rounded' />
            <Skeleton className='h-11 w-full rounded-full' />
          </li>
        ))}
      </ul>
      <p className='sr-only'>Loading the directory…</p>
    </>
  )
}

function DirectoryList({
  lenders,
  ownLeftOut,
  pair,
}: {
  lenders: DirectoryLenderView[]
  ownLeftOut: boolean
  pair: TermsPair
}) {
  if (lenders.length === 0) {
    return (
      <p className='bg-surface text-muted rounded-3xl px-6 py-12 text-center'>
        <UnitText>{emptyDirectoryText(pair, ownLeftOut)}</UnitText>
      </p>
    )
  }
  return (
    <ul className={CARD_GRID}>
      {lenders.map(({ name, keyText, terms, published }) => (
        <li key={keyText}>
          <LenderCard
            name={name}
            keyText={keyText}
            terms={terms}
            pair={pair}
            published={published}
            fill='surface'
            action={
              // The only link that marks path 1: the key check then compares against this key.
              <Link
                to={borrowLenderPath(keyText, { fromDirectory: true })}
                className={`${buttonVariants({ variant: 'primary' })} w-full`}
              >
                <span className='min-w-0 truncate'>
                  Borrow from <bdi>{name}</bdi>
                </span>
              </Link>
            }
          />
        </li>
      ))}
    </ul>
  )
}

/** The borrower's first step: a key the lender gave them, or a lender from the directory. */
export default function ChooseLenderView({
  note,
  keyValue,
  onKeyChange,
  onContinue,
  keyError,
  canContinue,
  directory,
  pair,
}: ChooseLenderViewProps) {
  const directoryId = useId()

  return (
    <div className='flex flex-col gap-7'>
      <BorrowerTitle step={0}>Choose a lender</BorrowerTitle>

      {note && <Notice role='alert'>{note}</Notice>}

      <PasteKey
        value={keyValue}
        onChange={onKeyChange}
        onContinue={onContinue}
        error={keyError}
        canContinue={canContinue}
      />

      <section aria-labelledby={directoryId} className='flex flex-col gap-4'>
        <div className='flex flex-col gap-1'>
          <div className='flex flex-wrap items-center gap-3'>
            <h2 id={directoryId} className={SECTION_TITLE}>
              Directory
            </h2>
            <PrivacyTag kind='public' />
          </div>
          {directory.kind === 'listed' && (
            <p className='text-muted text-sm'>
              {directoryCount(
                directory.lenders.length,
                directory.hiddenCount,
                directory.ownLeftOut,
              )}
            </p>
          )}
        </div>
        {directory.kind === 'loading' ? (
          <DirectorySkeleton />
        ) : directory.kind === 'failed' ? (
          directory.alert
        ) : (
          <DirectoryList
            lenders={directory.lenders}
            ownLeftOut={directory.ownLeftOut}
            pair={pair}
          />
        )}
      </section>
    </div>
  )
}
