// Repay on the canvas's figures, with an installment of 3,000 USDt typed and a static payment
// panel: `/dev/borrow/repay`. The amount responds to typing and to "All I owe", by the page's rules.
// Without the loan, a saved full repayment in the reduced panel: `?failed` while the scan failed,
// `?unopened` while its terms did not open; `&installment` makes it a saved installment, which is
// only discarded.
import { useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { SAVED_INSTALLMENT_WITHOUT_LOAN_NOTE } from '@/areas/borrow/repay/repayEntry'
import {
  dueLine,
  loanSoFar,
  paymentEffect,
  paymentLabel,
  savedPaymentFacts,
} from '@/areas/borrow/repay/repayFacts'
import RepayView, {
  LoanNote,
  PaymentForm,
  PaymentHeading,
  PaymentNotes,
  SavedPaymentFacts,
  SavedPaymentView,
} from '@/areas/borrow/repay/RepayView'
import { OffersLoadError } from '@/components/OffersLoadError'
import UnsentNotice from '@/components/tx/UnsentNotice'
import { UiButton } from '@/components/ui/UiButton'
import { unitsToDecimal } from '@/privateLending/lenderTerms'
import { repayPlan } from '@/privateLending/repayPlan'

import { FIXTURE_PAIR as PAIR, useFixtureFormat } from '../lender/fixtures'
import { FIXTURE_REPAY as LOAN } from './fixtures'

const { principal: PRINCIPAL } = PAIR
const OWED_TEXT = unitsToDecimal(LOAN.owed, PRINCIPAL.decimals)

const noop = () => undefined

/**
 * The page without the loan, with a saved payment: as `SavedPaymentPanel` lays out `PrivateTxPanel`
 * on a saved record, without a transaction behind it.
 */
function SavedPaymentFixture({ failed, installment }: { failed: boolean; installment: boolean }) {
  const headingId = useId()
  const FMT = useFixtureFormat()
  const { rows } = savedPaymentFacts(installment, FMT)
  return (
    <SavedPaymentView
      alert={
        failed ? (
          <OffersLoadError
            title='Couldn’t load your loans'
            error={new Error('The indexer did not answer.')}
            onRetry={noop}
          />
        ) : (
          <LoanNote>Its terms could not be opened; retried on the next sync.</LoanNote>
        )
      }
      panel={
        <section aria-labelledby={headingId} className='flex flex-col gap-4'>
          <div className='flex flex-col gap-5'>
            <PaymentHeading id={headingId} />
            <div className='flex flex-col gap-4'>
              <SavedPaymentFacts rows={rows} />
              <UnsentNotice
                unsent={{ txid: 'cd'.repeat(32), message: null }}
                blockedNote={installment ? SAVED_INSTALLMENT_WITHOUT_LOAN_NOTE : null}
                discardError={null}
                onDiscard={noop}
              />
              {!installment && (
                <UiButton className='w-full' variant='primary'>
                  Broadcast again
                </UiButton>
              )}
            </div>
          </div>
          <PaymentNotes installment={installment} />
        </section>
      }
    />
  )
}

export default function RepayFixture() {
  const [params] = useSearchParams()
  if (params.has('failed') || params.has('unopened')) {
    return (
      <SavedPaymentFixture failed={params.has('failed')} installment={params.has('installment')} />
    )
  }
  return <LoanFixture />
}

/** The loan, read, with its payment form. */
function LoanFixture() {
  const [amount, setAmount] = useState(LOAN.typed)
  const [message, setMessage] = useState('')
  const headingId = useId()
  const FMT = useFixtureFormat()
  const plan = repayPlan({
    remaining: LOAN.owed,
    amountText: amount,
    decimals: PRINCIPAL.decimals,
    symbol: PRINCIPAL.symbol,
    tipHeight: LOAN.tipHeight,
    expiry: LOAN.tipHeight + LOAN.blocksLeft,
    installmentCount: LOAN.installments,
  })
  const loan = {
    owed: LOAN.owed,
    held: LOAN.held,
    total: LOAN.collateral,
    repayment: LOAN.repayment,
  }

  return (
    <RepayView
      lenderName={LOAN.lenderName}
      due={dueLine(LOAN.blocksLeft, LOAN.now)}
      overdue={false}
      soFar={loanSoFar({ ...loan, paid: LOAN.paid }, FMT)}
      panel={
        // As `RepayPanel` lays out `PrivateTxPanel`, without a transaction behind it.
        <section aria-labelledby={headingId} className='flex flex-col gap-4'>
          <div className='flex flex-col gap-5'>
            <PaymentHeading id={headingId} />
            <div className='flex flex-col gap-4'>
              <PaymentForm
                lenderName={LOAN.lenderName}
                amount={amount}
                onAmountChange={setAmount}
                unit={PRINCIPAL.symbol}
                amountError={plan.kind === 'refused' ? plan.message : undefined}
                owed={FMT.principal(LOAN.owed)}
                onAllOwed={() => setAmount(OWED_TEXT)}
                plan={plan.kind === 'refused' ? null : plan.kind}
                effect={paymentEffect({ ...loan, plan }, FMT)}
                message={message}
                onMessageChange={setMessage}
              />
              <UiButton className='w-full' variant='primary' isDisabled={plan.kind === 'refused'}>
                {paymentLabel(plan, LOAN.principal, PRINCIPAL)}
              </UiButton>
            </div>
          </div>
          <PaymentNotes lenderName={LOAN.lenderName} installment={plan.kind === 'installment'} />
        </section>
      }
    />
  )
}
