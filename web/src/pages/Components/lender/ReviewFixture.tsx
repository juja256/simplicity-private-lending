// Review on the canvas's figures, with a static Accept panel: `/dev/lend/review`,
// `/dev/lend/review?outside` for a proposal outside two of the lender's terms, and `?named` for a
// borrower whose key has a directory entry.
import { useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { receivedLine, reviewFacts, reviewTitle, signerNote } from '@/areas/lend/review/reviewFacts'
import ReviewView, {
  AcceptFacts,
  AcceptNotes,
  OutsideTermsCheck,
  ReplyField,
} from '@/areas/lend/review/ReviewView'
import { termRows } from '@/areas/lend/review/termRows'
import { UiButton } from '@/components/ui/UiButton'
import type { TermsVerdict } from '@/privateLending/proposalCheck'
import { formatHeight } from '@/utils/format'

import { FIXTURE_PAIR as PAIR, FIXTURE_REVIEW, useFixtureFormat } from './fixtures'

const { terms, figures } = FIXTURE_REVIEW

const OUTSIDE: TermsVerdict = {
  kind: 'outside',
  breaches: ['TermBelowRange', 'AprBelowMinimum'],
  labels: ['term shorter than 30 days', 'APR below 6 %'],
}

export default function ReviewFixture() {
  const [params] = useSearchParams()
  const outside = params.has('outside')
  const verdict: TermsVerdict = outside ? OUTSIDE : { kind: 'within' }
  const [ticked, setTicked] = useState(false)
  const [reply, setReply] = useState('')
  const headingId = useId()
  const FMT = useFixtureFormat()

  return (
    <ReviewView
      title={reviewTitle(terms.principalAmount, figures.termBlocks, FMT)}
      received={receivedLine(FIXTURE_REVIEW.tipHeight, FIXTURE_REVIEW.createdAt, {
        kind: 'confirmed',
        height: FIXTURE_REVIEW.createdAt,
      })}
      facts={reviewFacts(terms, figures, FIXTURE_REVIEW.tipHeight, FIXTURE_REVIEW.now, FMT)}
      check={termRows(
        verdict,
        FIXTURE_REVIEW.ownPair,
        {
          principal: terms.principalAmount,
          collateral: terms.collateralAmount,
          aprBps: figures.aprBps,
          termBlocks: figures.termBlocks,
        },
        PAIR,
        FMT,
      )}
      borrower={{
        keyText: FIXTURE_REVIEW.borrowerKeyText,
        ...(params.has('named') ? { name: 'Northwind Bank' } : {}),
        message: { txid: 'ab'.repeat(32), text: FIXTURE_REVIEW.message },
      }}
      accept={
        // As `AcceptPanel` lays out `PrivateTxPanel`, without a transaction behind it.
        <section aria-labelledby={headingId} className='flex flex-col gap-4'>
          <div className='flex flex-col gap-5'>
            <h2 id={headingId} className='font-display text-section font-semibold'>
              Accept
            </h2>
            <div className='flex flex-col gap-4'>
              <AcceptFacts
                lend={FMT.principal(terms.principalAmount)}
                have={FIXTURE_REVIEW.balance}
                dueBy={`block ${formatHeight(terms.loanExpirationTime)}`}
              />
              <div className='flex flex-col gap-4'>
                {verdict.kind !== 'within' && (
                  <OutsideTermsCheck verdict={verdict} isSelected={ticked} onChange={setTicked} />
                )}
                <ReplyField value={reply} onChange={setReply} />
              </div>
              <UiButton
                className='w-full'
                variant='primary'
                isDisabled={verdict.kind !== 'within' && !ticked}
              >
                Accept and lend
              </UiButton>
            </div>
          </div>
          <AcceptNotes signerNote={signerNote('jade')} />
        </section>
      }
    />
  )
}
