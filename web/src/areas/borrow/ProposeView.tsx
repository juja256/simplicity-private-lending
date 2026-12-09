// Propose as the canvas draws it (`Borrow-Propose`, `Borrow-D-Propose`, `Borrow-ProposeKey`): the
// lender's key, checked against the directory (path 1 of spec 5.4) or the one the borrower came with
// (path 2); the loan's four fields and the private message on the left; the summary, what everyone
// else sees and "Lock collateral and send" in a panel on the right. The view takes its data as props
// and slots and reads no provider, so the dev fixtures (`/dev/borrow/propose`) render it as the
// page does.
import { Skeleton } from '@heroui/react'
import { type FormEvent, type ReactNode, useId } from 'react'
import { Link } from 'react-router-dom'

import type { CollateralInput } from '@/areas/collateralInput'
import CheckIcon from '@/components/icons/CheckIcon'
import ChevronLeftIcon from '@/components/icons/ChevronLeftIcon'
import LendingKey from '@/components/LendingKey'
import MessageField from '@/components/MessageField'
import Notice from '@/components/Notice'
import OutsiderView from '@/components/OutsiderView'
import PrivacyTag from '@/components/PrivacyTag'
import { UiButton } from '@/components/ui/UiButton'
import { UiTextField } from '@/components/ui/UiTextField'
import { RoutePath } from '@/constants/routes'
import { shortKeyText } from '@/privateLending/keyText'
import type { TermsPair } from '@/privateLending/lenderTerms'
import type { ProposalForm, ProposalFormErrors } from '@/privateLending/proposalCheck'
import type { CoinNotice } from '@/privateLending/splitCoins'
import { CREATION_MIN_COINS } from '@/privateLending/wallet'

import BorrowerTitle from './BorrowerTitle'
import { consoleBadgeWithoutTerms } from './proposeEntry'
import type { ProposeBlock } from './proposeSend'

const PANEL = 'bg-surface flex min-w-0 flex-col rounded-3xl p-5 sm:p-6'
const SECTION_TITLE = 'font-display text-section font-semibold'

/** Who the proposal goes to, as the page shows it. */
export type ProposeLender =
  /**
   * Path 1: a listed lender, whose key `keyCheck` (the `KeyCheck` field) compares; `keyTick`: the
   * field is empty, so the check offers its tick to send to the directory's key anyway.
   */
  | { path: 'directory'; name: string; keyText: string; keyCheck: ReactNode; keyTick: boolean }
  /**
   * Path 2: the route's key, with its verified directory entry if it has one, and whether that
   * entry published terms for the pair; or `unverified` when its entry does not verify; or
   * `directoryUnavailable` when the directory failed to load, so what it holds is unknown.
   */
  | {
      path: 'pasted'
      keyText: string
      entry?: { name: string; hasTerms: boolean }
      unverified?: boolean
      directoryUnavailable?: boolean
    }

/** The summary's figures (`summaryFigures`) and the date to repay by. */
export interface ProposeSummary {
  repayment: string
  interest: string
  collateral: string
  repayBy: string
  /**
   * The APR the amounts make, when the interest rounded up makes it read otherwise than the APR
   * typed (`roundedUpApr`); null when they read the same.
   */
  roundedApr: { apr: string; step: string; warning: boolean } | null
}

export interface ProposeViewProps {
  lender: ProposeLender
  pair: TermsPair
  form: ProposalForm
  /** The unit "You lock" takes, the form's: whole coins, or whole sats. */
  collateralInput: Pick<CollateralInput, 'unit' | 'inputMode'>
  /** `proposalHints`: under each field while it has no error. */
  hints: Record<keyof ProposalForm, string | null>
  errors: ProposalFormErrors | null
  onFieldChange: (field: keyof ProposalForm, value: string) => void
  message: string
  onMessageChange: (value: string) => void
  /** Null while the form makes no proposal. */
  summary: ProposeSummary | null
  /** The principal and the collateral, blurred in What everyone else sees. */
  outsider: { principal: string; collateral: string }
  /**
   * Too few coins for a proposal, with "Split coins", or a split on its way (`proposeCoinNotice`).
   */
  coinNotice: CoinNotice
  /** "Split coins" opens its dialog (`splitOffer`); else it is disabled. */
  canSplit: boolean
  onSplitCoins: () => void
  /** Why the wallet's coins cannot pay the collateral and the fee, or null. */
  coinProblem: string | null
  /** A signed creation that was not broadcast waits in My loans. */
  hasUnsentCreation: boolean
  /** `proposeSend`'s block: "Lock collateral and send" is enabled only without one. */
  blocked: ProposeBlock | null
  /** "Lock collateral and send", or Enter in a field. */
  onSend: () => void
}

/** "All lenders", back to Choose a lender. */
function BackToLenders() {
  return (
    <Link
      to={RoutePath.Borrow}
      className='text-muted hover:text-foreground inline-flex min-h-11 items-center gap-1.5 self-start'
    >
      <ChevronLeftIcon className='size-4.5' />
      All lenders
    </Link>
  )
}

/** The two columns: the key and the loan on the left, the send panel on the right; one on a phone. */
function Columns({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  return (
    <div className='flex flex-wrap items-start gap-5'>
      <div className='flex min-w-0 flex-[999_1_560px] flex-col gap-5'>{main}</div>
      <aside className={`${PANEL} shadow-panel flex-[1_1_340px] gap-4`}>{aside}</aside>
    </div>
  )
}

/** An amount and its unit, kept on one line. */
function Amount({ children }: { children: ReactNode }) {
  return <span className='whitespace-nowrap tabular-nums'>{children}</span>
}

/**
 * The summary's sentence on the interest. When it rounds up to a higher APR than the one typed,
 * it says which, in the warning box when that is 1.5 times the APR typed or more.
 */
function InterestSentence({ summary }: { summary: ProposeSummary }) {
  const rounded = summary.roundedApr
  if (rounded === null) {
    return (
      <>
        That&apos;s <Amount>{summary.interest}</Amount> of interest.
      </>
    )
  }
  return (
    <>
      That&apos;s <Amount>{summary.interest}</Amount> of interest:{' '}
      <span className='whitespace-nowrap'>{rounded.apr}</span> a year, because interest rounds up to{' '}
      <Amount>{rounded.step}</Amount>.
    </>
  )
}

/** Path 2's key: the one the borrower came with, and what the directory says of it, if anything. */
function PastedKeyPanel({
  keyText,
  entry,
  unverified,
  directoryUnavailable,
  pair,
}: {
  keyText: string
  entry?: { name: string; hasTerms: boolean }
  unverified: boolean
  directoryUnavailable: boolean
  pair: TermsPair
}) {
  const headingId = useId()
  const name = <bdi className='text-on-night font-semibold wrap-anywhere'>{entry?.name}</bdi>
  return (
    <section
      aria-labelledby={headingId}
      className='surface-night flex flex-col gap-2.5 rounded-3xl p-5 sm:p-[22px]'
    >
      <p id={headingId} className='text-note text-muted'>
        Lender&apos;s key
      </p>
      <LendingKey keyText={keyText} form='full' />
      <p className='text-on-night-accent flex items-center gap-2 font-semibold'>
        <CheckIcon className='size-4 shrink-0' />A valid lending key
      </p>
      <p className='text-muted text-sm wrap-break-word'>
        {directoryUnavailable ? (
          <>
            The directory could not be loaded, so its name and terms for this key are unknown.
            That&apos;s fine if your lender gave you the key directly.
          </>
        ) : entry === undefined ? (
          unverified ? (
            <>Its entry in the directory doesn&apos;t verify, so no name or terms are used.</>
          ) : (
            <>
              It isn&apos;t in the directory, so there&apos;s no name and no published terms.
              That&apos;s fine if your lender gave you the key directly.
            </>
          )
        ) : entry.hasTerms ? (
          <>
            Listed in the directory as {name}, a name its owner chose. Its published terms apply
            below.
          </>
        ) : (
          <>
            Listed in the directory as {name}, a name its owner chose. It has published no terms for{' '}
            <Amount>{pair.principal.symbol}</Amount> against{' '}
            <Amount>{pair.collateral.symbol}</Amount>.
          </>
        )}
      </p>
      <Link
        to={RoutePath.Borrow}
        className='inline-flex min-h-11 items-center self-start text-sm font-semibold underline underline-offset-4'
      >
        Use a different key
      </Link>
    </section>
  )
}

/**
 * Why sending waits, when no field or notice on the page already says so. The key check's tick is
 * named only while it is on offer (`keyTick`, path 1's empty field).
 */
function blockedText(blocked: ProposeBlock | null, name: ReactNode, keyTick: boolean): ReactNode {
  switch (blocked) {
    case 'key':
      return keyTick ? (
        <>Paste {name}&apos;s key, or confirm you want to send without it.</>
      ) : (
        <>Paste {name}&apos;s key.</>
      )
    case 'tip':
      return 'Loading the chain tip…'
    case 'coins-loading':
      return 'Loading your coins…'
    default:
      return null
  }
}

/** A proposal to one lender's key, and the panel that sends it. */
export default function ProposeView({
  lender,
  pair,
  form,
  collateralInput,
  hints,
  errors,
  onFieldChange,
  message,
  onMessageChange,
  summary,
  outsider,
  coinNotice,
  canSplit,
  onSplitCoins,
  coinProblem,
  hasUnsentCreation,
  blocked,
  onSend,
}: ProposeViewProps) {
  const formId = useId()
  const loanId = useId()
  // Path 2 names the lender only in its key panel, as the name its owner chose: nothing checks
  // the key, so a lookalike's link must not read like a checked lender anywhere else.
  const name =
    lender.path === 'directory' ? <bdi className='wrap-anywhere'>{lender.name}</bdi> : 'the lender'
  const hasTerms = lender.path === 'directory' || lender.entry?.hasTerms === true
  // Without terms, what the lender's console will mark the proposal: it depends on what the
  // directory holds of the key.
  const badgeWithoutTerms = consoleBadgeWithoutTerms(
    lender.path === 'pasted' && lender.directoryUnavailable === true
      ? 'unknown'
      : lender.path === 'pasted' && lender.entry === undefined
        ? lender.unverified
          ? 'unverified'
          : 'unlisted'
        : 'listed',
  )
  const { principal } = pair

  const fields: {
    field: keyof ProposalForm
    label: string
    unit: string
    inputMode: 'decimal' | 'numeric'
  }[] = [
    { field: 'principal', label: 'You borrow', unit: principal.symbol, inputMode: 'decimal' },
    { field: 'days', label: 'For', unit: 'days', inputMode: 'numeric' },
    {
      field: 'collateral',
      label: 'You lock',
      unit: collateralInput.unit,
      inputMode: collateralInput.inputMode,
    },
    { field: 'aprPercent', label: 'At APR', unit: '%', inputMode: 'decimal' },
  ]

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSend()
  }

  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-col gap-1'>
        <BackToLenders />
        <BorrowerTitle step={1}>
          {lender.path === 'directory' ? (
            <>Propose a loan to {name}</>
          ) : (
            'Propose a loan to this key'
          )}
        </BorrowerTitle>
        {lender.path === 'directory' && (
          <p className='text-muted text-note'>
            <span className='font-mono' title={lender.keyText}>
              {shortKeyText(lender.keyText)}
            </span>
            , from the directory
          </p>
        )}
      </div>

      <Columns
        main={
          <>
            {lender.path === 'directory' ? (
              lender.keyCheck
            ) : (
              <PastedKeyPanel
                keyText={lender.keyText}
                entry={lender.entry}
                unverified={lender.unverified === true}
                directoryUnavailable={lender.directoryUnavailable === true}
                pair={pair}
              />
            )}

            {/* The key check stays outside the form: Enter in it must not send the proposal. */}
            <form id={formId} onSubmit={submit} className='flex flex-col gap-5'>
              <section aria-labelledby={loanId} className={`${PANEL} gap-4`}>
                <div className='flex flex-col gap-1'>
                  <div className='flex flex-wrap items-center gap-3'>
                    <h2 id={loanId} className={SECTION_TITLE}>
                      Your loan
                    </h2>
                    <PrivacyTag kind='private' />
                  </div>
                  <p className='text-muted text-sm wrap-break-word'>
                    Only you and {name} can read these figures.
                  </p>
                </div>
                <div className='grid gap-4 sm:grid-cols-2'>
                  {fields.map(({ field, label, unit, inputMode }) => (
                    <UiTextField
                      key={field}
                      label={label}
                      inputMode={inputMode}
                      autoComplete='off'
                      value={form[field]}
                      onChange={value => onFieldChange(field, value)}
                      endContent={unit}
                      description={hints[field]}
                      errorMessage={errors?.[field]}
                    />
                  ))}
                </div>
              </section>

              {!hasTerms && (
                <Notice>
                  <strong>No terms to check against.</strong> Use the figures you agreed with your
                  lender.{' '}
                  {badgeWithoutTerms === null
                    ? 'Their console marks this proposal by what their directory entry holds'
                    : `Their console will mark this proposal "${badgeWithoutTerms}"`}
                  , and they decide on it by hand.
                </Notice>
              )}

              <section className='flex flex-col gap-2'>
                <MessageField
                  channel='creation'
                  label={<>Private message to {name} (optional)</>}
                  value={message}
                  onChange={onMessageChange}
                />
                <p className='text-muted text-xs'>
                  It is not part of the loan&apos;s terms, and nothing enforces it.
                </p>
              </section>
            </form>
          </>
        }
        aside={
          <>
            <section aria-label='Summary' className='flex flex-col gap-3 wrap-break-word'>
              {summary === null ? (
                <p className='text-section font-display text-muted font-semibold'>
                  {hasTerms
                    ? 'Bring each field within the terms to see what you repay.'
                    : 'Fill in each field to see what you repay.'}
                </p>
              ) : (
                <>
                  <p className='text-section font-display font-semibold'>
                    You repay <Amount>{summary.repayment}</Amount> by{' '}
                    <span className='whitespace-nowrap'>{summary.repayBy}</span>.
                  </p>
                  {summary.roundedApr?.warning === true && (
                    <Notice>
                      <p>
                        <InterestSentence summary={summary} />
                      </p>
                    </Notice>
                  )}
                  <p className='text-ink-body'>
                    {summary.roundedApr?.warning !== true && (
                      <>
                        <InterestSentence summary={summary} />{' '}
                      </>
                    )}
                    Pay it in installments or all at once; each installment gives back its share of
                    your <Amount>{summary.collateral}</Amount>. If you haven&apos;t repaid by then,{' '}
                    {name} keeps what&apos;s left of it.
                  </p>
                </>
              )}
            </section>

            <OutsiderView
              rows={[
                { label: 'Principal', value: outsider.principal, hidden: true },
                { label: 'Collateral', value: outsider.collateral, hidden: true },
                { label: 'That a private loan was created', value: 'at its block', hidden: false },
              ]}
            />

            {coinNotice.kind === 'few' && (
              <Notice className='flex flex-col gap-2'>
                <p>
                  A proposal needs {CREATION_MIN_COINS} confirmed{' '}
                  <Amount>{pair.collateral.symbol}</Amount> coins, and your wallet has{' '}
                  {coinNotice.have}.
                </p>
                <UiButton
                  className='self-start'
                  variant='secondary'
                  isDisabled={!canSplit}
                  onPress={onSplitCoins}
                >
                  Split coins
                </UiButton>
              </Notice>
            )}
            {coinNotice.kind === 'splitting' && (
              <Notice>
                <p role='status'>
                  Splitting your coins. The form unlocks when the transaction confirms, in about a
                  minute.
                </p>
              </Notice>
            )}
            {coinProblem && <Notice>{coinProblem}</Notice>}
            {hasUnsentCreation && (
              <Notice>
                A proposal you signed was not sent. Send it again or discard it in{' '}
                <Link to={RoutePath.BorrowLoans} className='underline'>
                  My loans
                </Link>{' '}
                before you make another: a new proposal could spend the same coins.
              </Notice>
            )}

            <div className='flex flex-col gap-2'>
              <UiButton
                type='submit'
                form={formId}
                variant='primary'
                className='w-full'
                isDisabled={blocked !== null}
              >
                Lock collateral and send
              </UiButton>
              <p role='status' className='text-muted text-center text-sm empty:hidden'>
                {blockedText(blocked, name, lender.path === 'directory' && lender.keyTick)}
              </p>
              <p className='text-muted text-center text-sm wrap-break-word'>
                Until {name} accepts, you can cancel and take your collateral back.
              </p>
            </div>
          </>
        }
      />
    </div>
  )
}

/** The page's two columns while the wasm and the directory load. */
export function ProposeSkeleton() {
  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-col gap-1'>
        <BackToLenders />
        <p role='status' className='sr-only'>
          Loading the lender…
        </p>
        <Skeleton className='h-10 w-full max-w-md rounded-xl' />
      </div>
      <Columns
        main={
          <>
            <Skeleton className='h-40 w-full rounded-3xl' />
            <div className={PANEL}>
              <Skeleton className='h-48 w-full rounded-2xl' />
            </div>
          </>
        }
        aside={<Skeleton className='h-72 w-full rounded-2xl' />}
      />
    </div>
  )
}

/** What failed before the page could open: `alert` says what, with Try again where it helps. */
export function ProposePending({ alert }: { alert: ReactNode }) {
  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-col gap-1'>
        <BackToLenders />
        <BorrowerTitle step={1}>Propose a loan</BorrowerTitle>
      </div>
      {alert}
    </div>
  )
}
