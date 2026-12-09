// Profile and terms as the canvas draws it (`Lend-Profile`): the title, the lending key on a night
// panel, then the name and terms beside an aside of how borrowers see the lender and its place in
// the directory. The view takes its data as props and reads no provider, so the dev fixtures
// (`/dev/lend/profile`) render it as the page does.
import { Skeleton } from '@heroui/react'
import { type FormEvent, type ReactNode, useId, useState } from 'react'

import CopyButton from '@/components/CopyButton'
import LenderCard from '@/components/LenderCard'
import LendingKey from '@/components/LendingKey'
import Notice from '@/components/Notice'
import PrivacyTag from '@/components/PrivacyTag'
import { UiButton } from '@/components/ui/UiButton'
import { UiTextField } from '@/components/ui/UiTextField'
import UnitText from '@/components/UnitText'
import { proposeLink } from '@/constants/routes'
import type { OwnEntry } from '@/privateLending/hooks/useDirectory'
import {
  lenderTermsFromForm,
  type LenderTermsInput,
  MAX_TERM_DAYS,
  otherPairs,
  type PairTermsForm,
  type PairTermsInput,
  type TermsPair,
  termsToPublish,
} from '@/privateLending/lenderTerms'
import { ErrorHandler } from '@/utils/errorHandler'

import { displayNameError, nameFieldError, shownName } from './displayName'
import { termsFormOf, verifiedOwnTerms } from './termsForm'

const SECTION_TITLE = 'font-display text-section font-semibold'

/** "Copy key" on the night panel: the panel's ink as its fill, as the canvas draws it. */
const ON_NIGHT_SOLID =
  '[--button-bg:var(--on-night)] [--button-bg-hover:var(--on-night-muted)] [--button-bg-pressed:var(--on-night-muted)] [--button-fg:var(--night)]'
/** "Copy link to propose to you" on the night panel: a veil of the panel's ink. */
const ON_NIGHT_QUIET =
  '[--button-bg:color-mix(in_oklab,var(--on-night)_10%,transparent)] [--button-bg-hover:color-mix(in_oklab,var(--on-night)_18%,transparent)] [--button-bg-pressed:color-mix(in_oklab,var(--on-night)_18%,transparent)] [--button-fg:var(--on-night)]'

/**
 * The lending key on the night panel (Public): all of it, with Copy key and Copy link to propose
 * to you; a placeholder while it is derived.
 */
function KeyPanel({ keyText }: { keyText: string | undefined }) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className='surface-night flex flex-col gap-3.5 rounded-3xl p-5 sm:p-7'
    >
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h2 id={headingId} className={SECTION_TITLE}>
          Your lending key
        </h2>
        <PrivacyTag kind='public' />
      </div>
      {keyText === undefined ? (
        <div className='flex flex-col gap-3.5' aria-hidden='true'>
          <div className='bg-on-night/10 h-14 w-full max-w-2xl animate-pulse rounded-2xl' />
          <div className='bg-on-night/10 h-11 w-64 animate-pulse rounded-full' />
        </div>
      ) : (
        <>
          <p className='text-xl tracking-[0.02em]'>
            <LendingKey keyText={keyText} form='full' copy='none' />
          </p>
          <div className='flex flex-wrap gap-2.5'>
            <CopyButton
              value={keyText}
              label='Copy key'
              copiedText='Key copied'
              variant='tertiary'
              size='md'
              className={ON_NIGHT_SOLID}
            />
            <CopyButton
              value={proposeLink(window.location.origin, keyText)}
              label='Copy link to propose to you'
              copiedText='Link copied'
              variant='tertiary'
              size='md'
              className={ON_NIGHT_QUIET}
            />
          </div>
        </>
      )}
      <p className='text-muted max-w-[52em]'>
        Borrowers send their proposals to this key. Give it to your clients through a channel they
        already trust; the app checks it against what they paste. It is not a payment address or a
        recovery phrase.
      </p>
    </section>
  )
}

/** The terms form's fields, in their order on the page, with the pair's units. */
function termsFields(pair: TermsPair): {
  field: keyof PairTermsForm
  label: string
  placeholder: string
  unit: string
}[] {
  const { collateral, principal } = pair
  return [
    { field: 'minAprPercent', label: 'Lowest APR', placeholder: '5', unit: '%' },
    {
      field: 'maxPrincipalPerCollateral',
      label: `Most principal per 1 ${collateral.symbol}`,
      placeholder: '50000',
      unit: principal.symbol,
    },
    { field: 'minTermDays', label: 'Shortest term', placeholder: '1', unit: 'days' },
    {
      field: 'maxTermDays',
      label: 'Longest term',
      placeholder: String(MAX_TERM_DAYS),
      unit: 'days',
    },
    {
      field: 'minPrincipal',
      label: 'Smallest principal',
      placeholder: '1',
      unit: principal.symbol,
    },
    {
      field: 'maxPrincipal',
      label: 'Largest principal',
      placeholder: '1000',
      unit: principal.symbol,
    },
  ]
}

/** The verified entry's pairs for other assets, which a publish signs again unchanged. */
function keptPairsNote(count: number): string {
  const pairs = count === 1 ? 'another pair' : `${count} other pairs`
  return `Your entry also has terms for ${pairs}. Publishing keeps them as they are.`
}

export interface EntryFormProps {
  /** The wallet's entry as read by its key and checked. */
  own: OwnEntry
  pair: TermsPair
  /** Signs the name with the terms and publishes them (the directory's `register`). */
  onPublish: (entry: { displayName: string; terms: LenderTermsInput }) => void
  isPending: boolean
  /** Why the last publish failed. */
  error: Error | null
}

/**
 * The directory entry's name and the pair's terms, in one form: the key signs them together, so
 * one publish changes either or both. The form opens on the wallet's entry only when it verified
 * against the key; otherwise both start empty. Mount it once the entry is known, keyed by the key:
 * it reads the entry only when it opens.
 */
export function EntryForm({ own, pair, onPublish, isPending, error }: EntryFormProps) {
  const verified = verifiedOwnTerms(own)
  const verifiedName = verified !== null ? shownName(own.entry?.display_name) : undefined
  const isUnverified = own.entry !== null && verified === null

  // Nothing the indexer serves pre-fills the form unless the key signed it.
  const [name, setName] = useState(verifiedName ?? '')
  // A field cleared says why "Sign and publish" is off; an empty one nobody typed in does not.
  const [nameEdited, setNameEdited] = useState(false)
  const [termsForm, setTermsForm] = useState<PairTermsForm>(() => termsFormOf(own, pair))

  const nameError = nameFieldError(name, nameEdited)
  const parsed = lenderTermsFromForm(termsForm, pair)
  const keptPairs = otherPairs(verified, pair).length
  const canPublish = displayNameError(name) === null && parsed.terms !== null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!canPublish || parsed.terms === null || isPending) return
    onPublish({ displayName: name, terms: termsToPublish(parsed.terms, verified, pair) })
  }

  return (
    <form className='flex flex-col gap-5' onSubmit={submit}>
      {isUnverified ? (
        <Notice>
          Your directory entry could not be verified against your key, so borrowers do not see it.
          Sign and publish your name and terms again to replace it.
        </Notice>
      ) : own.entry === null ? (
        <p className='text-muted text-sm'>
          You have not published a name and terms yet. Borrowers find you once you do.
        </p>
      ) : null}

      <UiTextField
        label='Name in the directory'
        value={name}
        onChange={value => {
          setName(value)
          setNameEdited(true)
        }}
        isDisabled={isPending}
        errorMessage={nameError}
        description='Anyone can choose any name. Borrowers are told to check your key, not your name.'
      />

      <fieldset className='flex flex-col gap-3'>
        <legend className='mb-3 text-sm font-semibold'>
          <UnitText>{`Terms for ${pair.collateral.symbol} collateral and ${pair.principal.symbol} loans`}</UnitText>
        </legend>
        <div className='grid gap-3.5 sm:grid-cols-2'>
          {termsFields(pair).map(({ field, label, placeholder, unit }) => (
            <UiTextField
              key={field}
              label={label}
              placeholder={placeholder}
              value={termsForm[field]}
              onChange={value => setTermsForm(form => ({ ...form, [field]: value }))}
              isDisabled={isPending}
              inputMode='decimal'
              endContent={unit}
              errorMessage={termsForm[field] === '' ? null : parsed.errors?.[field]}
            />
          ))}
        </div>
        {keptPairs > 0 && <p className='text-muted text-xs'>{keptPairsNote(keptPairs)}</p>}
      </fieldset>

      {error && (
        <Notice tone='danger' role='alert'>
          Your name and terms were not published: {ErrorHandler.describe(error)}
        </Notice>
      )}

      <div className='flex flex-wrap items-center gap-3.5'>
        <UiButton
          type='submit'
          variant='primary'
          size='lg'
          isDisabled={!canPublish}
          isPending={isPending}
          loadingText='Signing…'
        >
          Sign and publish
        </UiButton>
        <p className='text-muted max-w-[32em] text-sm'>
          You sign the name and the terms together with your lending key. The borrower app checks
          them against what each proposal asks for.
        </p>
      </div>
    </form>
  )
}

/** The verified entry, as the borrower app lists it. */
export interface SeenAs {
  name: string
  keyText: string
  /** The verified terms for the configured pair. */
  terms: PairTermsInput
}

/** The lender's place in the directory, and Remove from directory, which opens its dialog. */
export interface DirectoryView {
  /** The indexer serves an entry for the key, verified or not. */
  listed: boolean
  /** Opens `RemoveFromDirectoryDialog`. */
  onRemove: () => void
  /** Why the last removal failed. */
  error: Error | null
}

/** The wallet's entry: a placeholder while it loads, why it failed, or its parts. */
export type ProfileEntryView =
  | { kind: 'loading' }
  | { kind: 'failed'; error: unknown; onRetry: () => void }
  | {
      kind: 'known'
      /** "Published 3 hours ago", beside Name and terms, when the entry verified. */
      published?: string
      /** `EntryForm`, keyed by the lending key. */
      form: ReactNode
      /** The verified entry with terms for the pair, or null: borrowers don't see the lender. */
      seenAs: SeenAs | null
      directory: DirectoryView
    }

/** How borrowers see you: the lender card of the verified entry, never the form's draft. */
function HowBorrowersSeeYou({
  seenAs,
  pair,
}: {
  seenAs: SeenAs | null | undefined
  pair: TermsPair
}) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className='bg-surface flex flex-col gap-3 rounded-3xl p-5 sm:p-6'
    >
      <h2 id={headingId} className='text-note text-muted font-normal'>
        How borrowers see you
      </h2>
      {seenAs === undefined ? (
        <Skeleton className='h-36 w-full rounded-[1.25rem]' />
      ) : seenAs === null ? (
        <p className='text-muted text-sm'>
          Borrowers don&apos;t see you yet: sign and publish your name and terms.
        </p>
      ) : (
        <LenderCard name={seenAs.name} keyText={seenAs.keyText} terms={seenAs.terms} pair={pair} />
      )}
    </section>
  )
}

function DirectoryCard({ listed, onRemove, error }: DirectoryView) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className='bg-surface flex flex-col gap-2.5 rounded-3xl p-5 sm:p-6'
    >
      <h2 id={headingId} className='text-base font-semibold'>
        Directory
      </h2>
      {listed ? (
        <>
          <p className='text-ink-body text-sm'>
            Removing your entry hides you from the borrower app. Proposals and loans you already
            have stay as they are.
          </p>
          <UiButton variant='danger' className='self-start' onPress={onRemove}>
            Remove from directory
          </UiButton>
        </>
      ) : (
        <p className='text-muted text-sm'>You are not in the directory.</p>
      )}
      {error && (
        <Notice tone='danger' role='alert'>
          Your entry was not removed: {ErrorHandler.describe(error)}
        </Notice>
      )}
    </section>
  )
}

/** Name and terms, before its entry is known: a placeholder, or why it failed with a retry. */
function EntryPending({ entry }: { entry: Exclude<ProfileEntryView, { kind: 'known' }> }) {
  if (entry.kind === 'loading') {
    return (
      <div className='flex flex-col gap-5' aria-hidden='true'>
        <Skeleton className='h-20 w-full rounded-2xl' />
        <div className='grid gap-3.5 sm:grid-cols-2'>
          {[0, 1, 2, 3, 4, 5].map(index => (
            <Skeleton key={index} className='h-20 w-full rounded-2xl' />
          ))}
        </div>
        <Skeleton className='h-14 w-48 rounded-full' />
      </div>
    )
  }
  return (
    <Notice tone='danger' role='alert' className='flex flex-wrap items-center gap-2'>
      <span className='flex-1'>
        Your directory entry could not be loaded: {ErrorHandler.describe(entry.error)}
      </span>
      <UiButton size='sm' variant='ghost' onPress={entry.onRetry}>
        Try again
      </UiButton>
    </Notice>
  )
}

export interface ProfileViewProps {
  /** The lending key's `lk1` text; undefined while it is derived. */
  keyText: string | undefined
  /** Why the key could not be derived: without a key there is no entry, so the rest is left out. */
  keyError?: Error | null
  entry: ProfileEntryView
  pair: TermsPair
}

/**
 * The lender's profile: its lending key, which borrowers propose to, and the directory entry that
 * lists it for them, its name and its terms for the pair, which the key signs together.
 */
export default function ProfileView({ keyText, keyError, entry, pair }: ProfileViewProps) {
  const termsHeadingId = useId()

  return (
    <div className='flex flex-col gap-6'>
      <h1 className='text-title-phone sm:text-title font-display font-bold'>Profile and terms</h1>

      {keyError ? (
        <Notice tone='danger' role='alert'>
          Your lending key could not be derived: {ErrorHandler.describe(keyError)}
        </Notice>
      ) : (
        <>
          <KeyPanel keyText={keyText} />

          <div className='flex flex-wrap items-start gap-5'>
            <section
              aria-labelledby={termsHeadingId}
              className='bg-surface flex min-w-0 flex-[999_1_560px] flex-col gap-5 rounded-3xl p-5 sm:p-7'
            >
              <div className='flex flex-wrap items-center justify-between gap-3'>
                <h2 id={termsHeadingId} className={SECTION_TITLE}>
                  Name and terms
                </h2>
                <span className='inline-flex flex-wrap items-center gap-2'>
                  <PrivacyTag kind='public' />
                  {entry.kind === 'known' && entry.published && (
                    <span className='text-note text-muted'>{entry.published}</span>
                  )}
                </span>
              </div>
              {entry.kind === 'known' ? entry.form : <EntryPending entry={entry} />}
            </section>

            {entry.kind !== 'failed' && (
              <aside className='flex min-w-0 flex-[1_1_340px] flex-col gap-5'>
                <HowBorrowersSeeYou
                  seenAs={entry.kind === 'known' ? entry.seenAs : undefined}
                  pair={pair}
                />
                {entry.kind === 'known' && <DirectoryCard {...entry.directory} />}
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  )
}
