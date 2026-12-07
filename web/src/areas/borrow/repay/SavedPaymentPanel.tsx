import { useId } from 'react'

import { useAmountFormat } from '@/areas/amountFormat'
import PrivateTxPanel from '@/components/tx/PrivateTxPanel'

import { SAVED_INSTALLMENT_WITHOUT_LOAN_NOTE, type SavedWithoutLoan } from './repayEntry'
import { savedPaymentFacts } from './repayFacts'
import { PaymentHeading, PaymentNotes, SavedPaymentFacts } from './RepayView'

interface SavedPaymentPanelProps {
  /** The saved, unsent payment, and whether it may be broadcast again (`repayEntry`). */
  saved: SavedWithoutLoan
  /** Called as its broadcast again starts: the page holds the panel until "Done". */
  onStart: () => void
  /** Called on "Done" once the broadcast went through, and once the payment is discarded. */
  onDone: () => void
}

/**
 * The payment panel without the loan (the scan failed, or its terms did not open this sync), for a
 * payment this browser saved and did not send. It never builds: it only broadcasts the saved
 * record again, as built, or discards it. The broadcast again goes through `retryBroadcast`, as the
 * full panel sends a saved full repayment, with the same checks before it: none reads the loan
 * (`repayBroadcast` gives a full repayment no term check, and `borrowerSendable` always sends it).
 * A saved installment is only discarded: its broadcast is checked against the loan's term first.
 */
export default function SavedPaymentPanel({ saved, onStart, onDone }: SavedPaymentPanelProps) {
  const headingId = useId()
  const fmt = useAmountFormat()
  const installment = saved.record.kind === 'private_installment'
  const { eyebrow, rows } = savedPaymentFacts(installment, fmt)

  return (
    <section aria-labelledby={headingId} className='flex flex-col gap-4'>
      <PrivateTxPanel
        heading={<PaymentHeading id={headingId} />}
        onDone={onDone}
        label={eyebrow}
        eyebrow={eyebrow}
        summary={rows}
        // Mounted with its saved record, so the form offers only "Broadcast again" or "Discard".
        unsentTx={saved.record}
        execute={() => Promise.reject(new Error('A saved payment is only broadcast again.'))}
        beforeBroadcast={async () => onStart()}
        unsentBlockedNote={saved.sendable ? null : SAVED_INSTALLMENT_WITHOUT_LOAN_NOTE}
      >
        <SavedPaymentFacts rows={rows} />
      </PrivateTxPanel>
      <PaymentNotes installment={installment} />
    </section>
  )
}
