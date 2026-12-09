// Review as the canvas draws it (`Lend-Review`): the proposal's title and arrival, then the loan,
// the proposal against the lender's terms and the borrower on the left, and the Accept panel on
// the right. The view and the Accept panel's pieces take their data as props and read no
// provider, so the dev fixtures (`/dev/lend/review`) render them as the page does.
import { Checkbox, Skeleton } from '@heroui/react'
import { type ReactNode, useId } from 'react'
import { Link } from 'react-router-dom'

import type { PillView } from '@/areas/viewTypes'
import Figure from '@/components/Figure'
import CheckIcon from '@/components/icons/CheckIcon'
import ChevronLeftIcon from '@/components/icons/ChevronLeftIcon'
import TriangleExclamationIcon from '@/components/icons/TriangleExclamationIcon'
import LendingKey from '@/components/LendingKey'
import MessageField from '@/components/MessageField'
import { MessageEntry } from '@/components/MessageTimeline'
import Notice from '@/components/Notice'
import PrivacyTag from '@/components/PrivacyTag'
import StatusPill from '@/components/StatusPill'
import UnitText from '@/components/UnitText'
import { RoutePath } from '@/constants/routes'
import { MESSAGE_NOTE } from '@/privateLending/messages'
import type { TermsVerdict } from '@/privateLending/proposalCheck'

import type { ReviewFact } from './reviewFacts'
import type { TermRow } from './termRows'

const PANEL = 'bg-surface flex min-w-0 flex-col rounded-3xl p-5 sm:p-6'
const SECTION_TITLE = 'font-display text-section font-semibold'

/** "All proposals", back to the list. */
export function BackToProposals() {
  return (
    <Link
      to={RoutePath.LendProposals}
      className='text-muted hover:text-foreground inline-flex min-h-11 items-center gap-1.5 self-start'
    >
      <ChevronLeftIcon className='size-4.5' />
      All proposals
    </Link>
  )
}

/** The two columns: the proposal on the left, the Accept panel on the right; stacked on a phone. */
function Columns({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  return (
    <div className='flex flex-wrap items-start gap-5'>
      <div className='flex min-w-0 flex-[999_1_560px] flex-col gap-5'>{main}</div>
      <aside className={`${PANEL} shadow-panel flex-[1_1_340px]`}>{aside}</aside>
    </div>
  )
}

/** A panel with its `h2`, as a region named by it. */
function Panel({
  title,
  aside,
  className = '',
  children,
}: {
  title: string
  /** Beside the title, such as who can see what the panel shows. */
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className={`${PANEL} ${className}`}>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h2 id={headingId} className={SECTION_TITLE}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** The proposal's figure beside the lender's term; a term the proposal breaks reads in warning. */
function TermRowCard({ row }: { row: TermRow }) {
  const tone = row.within ? 'text-private-text' : 'text-warning-text'
  return (
    <div className='bg-surface-quiet flex flex-col gap-0.5 rounded-2xl px-4 py-3.5'>
      <span className='text-note text-muted'>
        <UnitText>{row.label}</UnitText>
        {!row.within && <span className='sr-only'>, outside your terms</span>}
      </span>
      <span
        className={`flex items-center gap-1.5 font-semibold tabular-nums ${row.within ? '' : tone}`}
      >
        {!row.within && <TriangleExclamationIcon className='size-4 shrink-0' />}
        <UnitText>{row.value}</UnitText>
      </span>
      <span className={`text-note ${tone}`}>
        <UnitText>{`Yours: ${row.yours}`}</UnitText>
      </span>
    </div>
  )
}

export interface ReviewBorrower {
  /** The borrower's `lk1` key. */
  keyText: string
  /**
   * The name of the key's directory entry, if one verified against the key: chosen by whoever
   * holds the key, and never checked by the app.
   */
  name?: string
  /** The message the proposal carries, part of its signed terms. */
  message?: { txid: string; text: string }
}

export interface ReviewViewProps {
  /** `reviewTitle`. */
  title: string
  /** `receivedLine`. */
  received: string
  /** `reviewFacts`. */
  facts: ReviewFact[]
  /** `termRows`, or the pill alone while there is no verdict. */
  check: { pill: PillView; rows: TermRow[] }
  borrower: ReviewBorrower
  /** Above the columns, such as why the proposal cannot be checked. */
  notice?: ReactNode
  /** The right-hand column: the Accept panel. */
  accept: ReactNode
}

/** A proposal to review, and its Accept panel. */
export default function ReviewView({
  title,
  received,
  facts,
  check,
  borrower,
  notice,
  accept,
}: ReviewViewProps) {
  const messageId = useId()
  return (
    <div className='flex flex-col gap-6'>
      <BackToProposals />
      <header className='flex flex-wrap items-end justify-between gap-3'>
        <div className='flex min-w-0 flex-col gap-1.5'>
          <h1 className='text-title-phone sm:text-title font-display font-bold'>{title}</h1>
          <p className='text-muted'>{received}</p>
        </div>
        <StatusPill tone='good' icon={<CheckIcon />}>
          Opened and verified with your key
        </StatusPill>
      </header>
      {notice}
      <Columns
        main={
          <>
            <Panel
              title='The loan'
              aside={<PrivacyTag kind='private'>Only you and the borrower</PrivacyTag>}
              className='gap-1'
            >
              <div className='grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-8 gap-y-3 pt-2 tabular-nums'>
                {facts.map(fact => (
                  <Figure
                    key={fact.label}
                    label={fact.label}
                    value={fact.value}
                    title={fact.title}
                    note={fact.note}
                  />
                ))}
              </div>
            </Panel>

            <Panel
              title='Against your terms'
              aside={<StatusPill tone={check.pill.tone}>{check.pill.text}</StatusPill>}
              className='gap-3'
            >
              {check.rows.length > 0 && (
                <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                  {check.rows.map(row => (
                    <TermRowCard key={row.label} row={row} />
                  ))}
                </div>
              )}
            </Panel>

            <Panel title='The borrower' className='gap-2.5'>
              <span className='text-note text-muted'>Lending key</span>
              <LendingKey keyText={borrower.keyText} form='full' />
              {borrower.name !== undefined ? (
                // A directory name is no identity (spec 5.5): whoever holds the key chose it.
                <p className='text-muted text-sm'>
                  Listed in the directory as{' '}
                  <bdi className='text-foreground font-medium'>{borrower.name}</bdi>. Whoever holds
                  this key chose that name; the app doesn&apos;t check it. If you lend only to known
                  clients, check the key against your own records.
                </p>
              ) : (
                <p className='text-muted text-sm'>
                  Borrowers don&apos;t publish a name. This key is everything the app knows about
                  them; check it against your own records if you lend only to known clients.
                </p>
              )}
              {borrower.message !== undefined && (
                <section
                  aria-labelledby={messageId}
                  className='bg-surface-quiet mt-2 flex flex-col gap-2 rounded-2xl p-4'
                >
                  <h3 id={messageId} className='text-note font-semibold'>
                    Message from the borrower
                  </h3>
                  <MessageEntry
                    message={{
                      phase: 'creation',
                      from: 'borrower',
                      txid: borrower.message.txid,
                      state: 'verified',
                      text: borrower.message.text,
                    }}
                    sender={{ name: borrower.name, keyText: borrower.keyText }}
                  />
                  <p className='text-note text-muted'>{MESSAGE_NOTE}</p>
                </section>
              )}
            </Panel>
          </>
        }
        aside={accept}
      />
    </div>
  )
}

/** The page's two columns while the scan loads. */
export function ReviewSkeleton() {
  return (
    <div className='flex flex-col gap-6'>
      <BackToProposals />
      <p role='status' className='sr-only'>
        Loading the proposal…
      </p>
      <div className='flex flex-col gap-2'>
        <Skeleton className='h-10 w-full max-w-md rounded-xl' />
        <Skeleton className='h-5 w-64 rounded' />
      </div>
      <Columns
        main={[0, 1, 2].map(index => (
          <div key={index} className={PANEL}>
            <Skeleton className='h-40 w-full rounded-2xl' />
          </div>
        ))}
        aside={<Skeleton className='h-72 w-full rounded-2xl' />}
      />
    </div>
  )
}

/** The Accept panel's rows: what the lender lends, has, and when it is due back. */
export function AcceptFacts({ lend, have, dueBy }: { lend: string; have: string; dueBy: string }) {
  return (
    <dl className='flex flex-col gap-1.5 tabular-nums'>
      <div className='flex flex-wrap justify-between gap-x-3'>
        <dt className='text-muted'>You lend</dt>
        <dd className='font-semibold'>
          <UnitText>{lend}</UnitText>
        </dd>
      </div>
      <div className='flex flex-wrap justify-between gap-x-3'>
        <dt className='text-muted'>You have</dt>
        <dd>
          <UnitText>{have}</UnitText>
        </dd>
      </div>
      <div className='flex flex-wrap justify-between gap-x-3'>
        <dt className='text-muted'>Due by</dt>
        <dd>{dueBy}</dd>
      </div>
    </dl>
  )
}

/** Why a proposal is not known to be within the lender's terms, in plain words. */
function verdictReasons(verdict: Exclude<TermsVerdict, { kind: 'within' }>): string[] {
  if (verdict.kind === 'outside') return verdict.labels
  return verdict.reason === 'no-terms'
    ? ['you have no published terms to check it against']
    : ['your published terms do not verify, so it cannot be checked against them']
}

/**
 * A proposal outside the lender's terms, or not checked against them: why, and the tick that
 * acceptance waits for.
 */
export function OutsideTermsCheck({
  verdict,
  isSelected,
  onChange,
}: {
  verdict: Exclude<TermsVerdict, { kind: 'within' }>
  isSelected: boolean
  onChange: (accept: boolean) => void
}) {
  return (
    <Notice className='flex flex-col gap-3'>
      <div className='flex flex-col gap-1'>
        <p>
          {verdict.kind === 'outside'
            ? 'This proposal is outside your terms:'
            : 'This proposal is not checked against your terms:'}
        </p>
        <ul className='list-disc pl-5'>
          {verdictReasons(verdict).map(reason => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </div>
      <Checkbox isSelected={isSelected} onChange={onChange}>
        <Checkbox.Content className='text-foreground'>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          Accept outside my terms
        </Checkbox.Content>
      </Checkbox>
    </Notice>
  )
}

/** The lender's private reply, carried by the acceptance. */
export function ReplyField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className='flex flex-col gap-2'>
      <MessageField
        channel='signed'
        label='Private reply (optional)'
        value={value}
        onChange={onChange}
      />
      <p className='text-muted text-xs'>
        Only the borrower can read it; you can read it again only in this browser. It is not part of
        the terms, and the contract does not enforce it.
      </p>
    </div>
  )
}

/** How the lender signs, when it signs, and what the chain shows of the acceptance. */
export function AcceptNotes({ signerNote }: { signerNote?: string }) {
  return (
    <div className='flex flex-col gap-4'>
      {signerNote !== undefined && <p className='text-note text-muted'>{signerNote}</p>}
      <div className='border-divider flex flex-col items-start gap-1.5 border-t pt-3.5'>
        <PrivacyTag kind='public' />
        <p className='text-ink-body text-sm'>
          That a private loan was accepted, at the block it confirms in. Not the amounts, the
          assets, the rate or your reply.
        </p>
      </div>
    </div>
  )
}
