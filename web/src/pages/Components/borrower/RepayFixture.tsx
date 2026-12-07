// Repay on the canvas's figures, with an installment of 3,000 USDt typed and a static payment
// panel: `/dev/borrow/repay`. The amount responds to typing and to "All I owe", by the page's rules.
import { useId, useState } from 'react'

import { dueLine, loanSoFar, paymentEffect, paymentLabel } from '@/areas/borrow/repay/repayFacts'
import RepayView, {
  PaymentForm,
  PaymentHeading,
  PaymentNotes,
} from '@/areas/borrow/repay/RepayView'
import { UiButton } from '@/components/ui/UiButton'
import { unitsToDecimal } from '@/privateLending/lenderTerms'
import { repayPlan } from '@/privateLending/repayPlan'

import { FIXTURE_FMT as FMT, FIXTURE_PAIR as PAIR } from '../lender/fixtures'
import { FIXTURE_REPAY as LOAN } from './fixtures'

const { principal: PRINCIPAL } = PAIR
const OWED_TEXT = unitsToDecimal(LOAN.owed, PRINCIPAL.decimals)

export default function RepayFixture() {
  const [amount, setAmount] = useState(LOAN.typed)
  const [message, setMessage] = useState('')
  const headingId = useId()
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
