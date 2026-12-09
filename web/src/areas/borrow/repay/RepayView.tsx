// Repay as the canvas draws it (`Borrow-Repay`, `Borrow-D-Repay`): the lender's name and when the
// loan is due, then the loan so far on the left and the payment panel on the right, as Review lays
// out its columns (one column on a phone, the loan so far first). The view and the payment panel's
// pieces take their data as props and read no provider, so the dev fixtures (`/dev/borrow/repay`)
// render them as the page does.
import { Skeleton } from '@heroui/react'
import { type ReactNode, useId } from 'react'
import { Link } from 'react-router-dom'

import type { FigureView } from '@/areas/viewTypes'
import Figure from '@/components/Figure'
import ChevronLeftIcon from '@/components/icons/ChevronLeftIcon'
import MessageField from '@/components/MessageField'
import PrivacyTag from '@/components/PrivacyTag'
import StatusPill from '@/components/StatusPill'
import { UiButton } from '@/components/ui/UiButton'
import { UiTextField } from '@/components/ui/UiTextField'
import UnitText from '@/components/UnitText'
import { RoutePath } from '@/constants/routes'

import BorrowerTitle from '../BorrowerTitle'

const PANEL = 'bg-surface flex min-w-0 flex-col rounded-3xl p-5 sm:p-6'
const SECTION_TITLE = 'font-display text-section font-semibold'

/** The lender by its directory name, or "the lender" ("The lender" to open a sentence). */
function Lender({ name, opensSentence = false }: { name?: string; opensSentence?: boolean }) {
  if (name !== undefined) return <bdi className='wrap-anywhere'>{name}</bdi>
  return opensSentence ? 'The lender' : 'the lender'
}

/** "My loans", back to the list. */
export function BackToLoans() {
  return (
    <Link
      to={RoutePath.BorrowLoans}
      className='text-muted hover:text-foreground inline-flex min-h-11 items-center gap-1.5 self-start'
    >
      <ChevronLeftIcon className='size-4.5' />
      My loans
    </Link>
  )
}

/** The two columns: the loan so far on the left, the payment panel on the right; one on a phone. */
function Columns({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  return (
    <div className='flex flex-wrap items-start gap-5'>
      <div className='flex min-w-0 flex-[999_1_560px] flex-col gap-5'>{main}</div>
      <aside className={`${PANEL} shadow-panel flex-[1_1_340px]`}>{aside}</aside>
    </div>
  )
}

/** Figures as `Figure`s: in two columns from 640 px with `pairs` (the loan so far), else one. */
function Figures({ figures, pairs = false }: { figures: FigureView[]; pairs?: boolean }) {
  return (
    <div className={`grid gap-x-8 gap-y-3 tabular-nums ${pairs ? 'sm:grid-cols-2' : ''}`}>
      {figures.map(figure => (
        <Figure key={figure.label} label={figure.label} value={figure.value} title={figure.title} />
      ))}
    </div>
  )
}

export interface RepayViewProps {
  /** The lender's verified directory name; "the lender" without one. */
  lenderName?: string
  /** `dueLine`, or null while the loan is not active or the tip is unknown. */
  due: string | null
  /** The term has ended: `due` is shown as a warning. */
  overdue: boolean
  /** `loanSoFar`, or empty while its figures cannot be shown, with `soFarNote` saying why. */
  soFar: FigureView[]
  soFarNote?: string
  /** The right-hand column: the payment panel (`RepayPanel`). */
  panel: ReactNode
}

/** One of the borrower's loans, to repay, and its payment panel. */
export default function RepayView({
  lenderName,
  due,
  overdue,
  soFar,
  soFarNote,
  panel,
}: RepayViewProps) {
  const soFarId = useId()
  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-col gap-1'>
        <BackToLoans />
        <BorrowerTitle step={2}>
          Repay <Lender name={lenderName} />
        </BorrowerTitle>
        {due !== null &&
          (overdue ? (
            <div className='flex pt-1'>
              <StatusPill tone='warning'>{due}</StatusPill>
            </div>
          ) : (
            <p className='text-muted'>{due}</p>
          ))}
      </div>

      <Columns
        main={
          <section aria-labelledby={soFarId} className={`${PANEL} gap-3`}>
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <h2 id={soFarId} className={SECTION_TITLE}>
                This loan so far
              </h2>
              <PrivacyTag kind='private' />
            </div>
            {soFar.length > 0 ? (
              <Figures figures={soFar} pairs />
            ) : (
              <p role='status' className='text-muted'>
                {soFarNote}
              </p>
            )}
          </section>
        }
        aside={panel}
      />
    </div>
  )
}

/** What became of a loan, or why its page cannot open, on a panel of its own. */
export function LoanNote({ children }: { children: ReactNode }) {
  return (
    <div className='bg-surface flex flex-col items-start gap-3 rounded-3xl px-6 py-10'>
      <p className='text-reading'>{children}</p>
    </div>
  )
}

/**
 * A payment this browser saved, reached without the loan: why the loan's page cannot open
 * (`alert`, the scan's error or the loan's note) on the left, and the reduced payment panel on the
 * right. The lender is not known without the loan's terms.
 */
export function SavedPaymentView({ alert, panel }: { alert: ReactNode; panel: ReactNode }) {
  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-col gap-1'>
        <BackToLoans />
        <BorrowerTitle step={2}>
          Repay <Lender />
        </BorrowerTitle>
      </div>
      <Columns main={alert} aside={panel} />
    </div>
  )
}

/** The page's two columns while the scan loads. */
export function RepaySkeleton() {
  return (
    <div className='flex flex-col gap-6'>
      <div className='flex flex-col gap-1'>
        <BackToLoans />
        <p role='status' className='sr-only'>
          Loading the loan…
        </p>
        <Skeleton className='h-10 w-full max-w-md rounded-xl' />
        <Skeleton className='mt-1 h-5 w-64 rounded' />
      </div>
      <Columns
        main={
          <div className={PANEL}>
            <Skeleton className='h-48 w-full rounded-2xl' />
          </div>
        }
        aside={<Skeleton className='h-80 w-full rounded-2xl' />}
      />
    </div>
  )
}

/** The payment panel's heading, which names its region. */
export function PaymentHeading({ id }: { id: string }) {
  return (
    <h2 id={id} className={SECTION_TITLE}>
      Your payment
    </h2>
  )
}

export interface PaymentFormProps {
  lenderName?: string
  /** The amount as typed: "You pay now". */
  amount: string
  onAmountChange: (value: string) => void
  /** The principal's symbol. */
  unit: string
  /** Why the plan refuses the amount, if it does. */
  amountError?: string
  /** What the loan still owes, as "All I owe" names it. */
  owed: string
  /** Puts what the loan still owes back in the field. */
  onAllOwed: () => void
  /** What the amount pays: an installment, the whole loan, or nothing (refused). */
  plan: 'installment' | 'full' | null
  /** `paymentEffect`. */
  effect: FigureView[]
  /** Under the installment warning: the term, the balance. */
  notices?: ReactNode
  message: string
  onMessageChange: (value: string) => void
}

/** What the message note says, by what the amount pays. */
function messageNote(plan: PaymentFormProps['plan']): string {
  switch (plan) {
    case 'installment':
      return 'The lender reads it, and you can read it again from your wallet on any device.'
    case 'full':
      return 'The lender reads it; you can read it again only in this browser.'
    default:
      return 'The lender reads it.'
  }
}

/**
 * The payment's form: the amount, starting at what the loan owes, with "All I owe"; what it pays
 * and does; the warning that installments are not refunded; and the private message.
 */
export function PaymentForm({
  lenderName,
  amount,
  onAmountChange,
  unit,
  amountError,
  owed,
  onAllOwed,
  plan,
  effect,
  notices,
  message,
  onMessageChange,
}: PaymentFormProps) {
  return (
    <div className='flex flex-col gap-4'>
      <div className='flex flex-col gap-2.5'>
        <UiTextField
          label='You pay now'
          inputMode='decimal'
          autoComplete='off'
          value={amount}
          onChange={onAmountChange}
          endContent={unit}
          errorMessage={amountError}
        />
        <UiButton variant='tertiary' className='max-w-full self-start' onPress={onAllOwed}>
          <span className='min-w-0 truncate'>All I owe: {owed}</span>
        </UiButton>
      </div>
      {plan !== null && (
        <div className='flex'>
          {plan === 'installment' ? (
            <StatusPill tone='neutral'>This is an installment</StatusPill>
          ) : (
            <StatusPill tone='good'>This repays the loan in full</StatusPill>
          )}
        </div>
      )}
      {effect.length > 0 && (
        <div className='flex flex-col gap-3'>
          <Figures figures={effect} />
          <p className='text-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm'>
            <PrivacyTag kind='private' />
            <span>
              Only you and <Lender name={lenderName} /> can read the amount.
            </span>
          </p>
        </div>
      )}
      <p className='text-muted text-sm'>
        Installments are not refunded if the loan is liquidated: the lender keeps them and the
        collateral.
      </p>
      {notices}
      <div className='flex flex-col gap-2'>
        <MessageField
          channel='signed'
          label={
            <>
              Private message to <Lender name={lenderName} /> (optional)
            </>
          }
          value={message}
          onChange={onMessageChange}
        />
        <p className='text-muted text-xs'>
          {messageNote(plan)} It is not part of the loan&apos;s terms, and nothing enforces it.
        </p>
      </div>
    </div>
  )
}

/** A saved payment, as it will be broadcast again: the transaction's summary rows. */
export function SavedPaymentFacts({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className='flex flex-col gap-1.5 tabular-nums'>
      {rows.map(row => (
        <div key={row.label} className='flex flex-wrap justify-between gap-x-3'>
          <dt className='text-muted'>{row.label}</dt>
          <dd className='font-semibold'>
            <UnitText>{row.value}</UnitText>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Under the action: what an installment costs, and what the chain shows of the payment. */
export function PaymentNotes({
  lenderName,
  installment,
}: {
  lenderName?: string
  installment: boolean
}) {
  return (
    <div className='flex flex-col gap-4'>
      {installment && (
        <p className='text-note text-muted'>
          Each installment is its own transaction with its own fee.{' '}
          <Lender name={lenderName} opensSentence /> claims it separately.
        </p>
      )}
      <div className='border-divider flex flex-col items-start gap-1.5 border-t pt-3.5'>
        <PrivacyTag kind='public' />
        <p className='text-ink-body text-sm'>
          {installment
            ? 'That the loan received a payment, at its block. Not how much.'
            : 'That the loan was repaid, at its block. Not how much.'}
        </p>
      </div>
    </div>
  )
}
