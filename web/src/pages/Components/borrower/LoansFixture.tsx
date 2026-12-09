// My loans on the canvas's four cards, after a new proposal that was not sent: `/dev/borrow/loans`,
// with `?saved` for the active loan with a saved payment to broadcast again, `?unread` for the
// active loan before its read, `?loading` before the scan answers, `?failed` for a scan that failed
// with nothing loaded and `?empty` for a borrower without loans. `?lastday` moves the accepted and
// the active loans' expiry to 5 h from the tip, `?overdue` past it: the accepted loan by 53 min,
// the active one by 2 days. The cards come from the page's rules (`loanCard`, `loanTotals`); the
// actions are static.
import { useSearchParams } from 'react-router-dom'

import { getTxExplorerUrl } from '@/api/esplora/utils'
import { loanCard, loanTotals, newProposalCard } from '@/areas/borrow/loanCard'
import MyLoansView, { LoanCard, NewProposalCard } from '@/areas/borrow/MyLoansView'
import { loanAmounts } from '@/areas/borrow/proposalForm'
import type { ActionView } from '@/areas/viewTypes'
import type { CollateralLeft } from '@/privateLending/collateralFigures'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import { BLOCKS_PER_DAY } from '@/privateLending/lenderTerms'
import { borrowerActions, type BorrowerStatus } from '@/privateLending/offerView'

import { FIXTURE_PAIR as PAIR, useFixtureFormat } from '../lender/fixtures'
import { FIXTURE_MY_LOANS as LOANS } from './fixtures'

const { tipHeight, now, waiting, repaid } = LOANS
const REPAY_PATH = '/dev/borrow/repay'
const NOT_READ: CollateralLeft = { kind: 'unread' }
const noop = () => undefined

/** Where `?lastday` and `?overdue` move a loan's expiry, in blocks from the tip. */
type TermBlocks = Record<'lastDay' | 'overdue', number>

/** `loan` with its expiry where `term` moves it, or as the canvas has it. */
function withTerm<L extends { terms: { expiry: number } }>(
  loan: L,
  term: keyof TermBlocks | null,
  blocks: TermBlocks,
): L {
  return term === null
    ? loan
    : { ...loan, terms: { ...loan.terms, expiry: tipHeight + blocks[term] } }
}

/** An action's button, as the page draws a dialog's action. */
function button(label: string, variant: ActionView['variant']): ActionView {
  return { kind: 'button', label, variant, onPress: noop }
}

/** The active loan, as read: Repay's figures. */
const ACTIVE_LOAN: LoanFigures = {
  loanOutpoint: `${'cd'.repeat(32)}:0`,
  installments: [{ outpoint: `${'ef'.repeat(32)}:2`, amount: LOANS.active.paid }],
  paid: LOANS.active.paid,
  remaining: LOANS.active.owed,
  collateral: LOANS.active.held,
}

const NEW_PROPOSAL_TXID = 'ab'.repeat(32)

/** The new proposal, signed and saved but not sent, at a tip where it can still be sent. */
const NEW_PROPOSAL = newProposalCard(
  {
    state: 'unsent',
    record: {
      txid: NEW_PROPOSAL_TXID,
      kind: 'private_create_offer',
      walletScriptPubkey: '',
      offerTxid: NEW_PROPOSAL_TXID,
      txHex: '',
      broadcastStatus: 'built',
      confirmationStatus: 'processing',
      confirmations: null,
      createdAt: now,
      updatedAt: now,
      creationTerm: { loanExpirationTime: tipHeight + 90 * BLOCKS_PER_DAY + 5, termDays: 90 },
    },
  },
  tipHeight,
)

/** A messages link as `MessagesLink` draws it, without the dialog behind it. */
function FixtureMessages({ count }: { count: number }) {
  return (
    <button
      type='button'
      className='text-private-ink cursor-pointer self-start text-sm hover:underline'
    >
      Messages ({count})
    </button>
  )
}

export default function LoansFixture() {
  const [params] = useSearchParams()
  const loading = params.has('loading')
  const failed = params.has('failed')
  const empty = params.has('empty')
  const saved = params.has('saved')
  const unread = params.has('unread')
  const term = params.has('overdue') ? 'overdue' : params.has('lastday') ? 'lastDay' : null
  const fmt = useFixtureFormat()
  const accepted = withTerm(LOANS.accepted, term, { lastDay: 300, overdue: -53 })
  const active = withTerm(LOANS.active, term, { lastDay: 300, overdue: -2 * BLOCKS_PER_DAY })

  const activeLoan = unread ? undefined : ACTIVE_LOAN
  const activeStatus: BorrowerStatus = {
    kind: 'active',
    blocksLeft: active.terms.expiry - tipHeight,
    ...(activeLoan === undefined ? {} : { paid: activeLoan.paid }),
  }
  const card = (
    status: BorrowerStatus,
    loan: (typeof LOANS)['accepted'],
    extra: { loan?: LoanFigures; collateral?: CollateralLeft } = {},
  ) =>
    loanCard(
      {
        status,
        terms: loan.terms,
        createdAt: loan.createdAt,
        aprBps: loan.aprBps,
        termDays: loan.termDays,
        name: loan.name,
        lenderKey: loan.keyText,
        tipHeight,
        nowMs: now,
        collateral: extra.collateral ?? NOT_READ,
        loan: extra.loan,
      },
      PAIR,
      fmt,
    )
  const owed = activeLoan?.remaining ?? active.terms.repayment
  const repayLabel = borrowerActions(loanAmounts(active.terms.principal, owed, PAIR.principal))
    .labels.repay

  const totalsLoan = (status: BorrowerStatus, loan: (typeof LOANS)['accepted']) => ({
    status,
    principal: loan.terms.principal,
    repayment: loan.terms.repayment,
    receive: status.kind === 'accepted',
  })
  const totals = loanTotals(
    [
      totalsLoan({ kind: 'accepted' }, accepted),
      { ...totalsLoan(activeStatus, active), remaining: activeLoan?.remaining },
      totalsLoan({ kind: 'waiting' }, waiting),
      totalsLoan({ kind: 'repaid' }, repaid),
    ],
    PAIR,
  )

  const scanned = !(loading || failed)
  return (
    <MyLoansView
      scan={{
        data: scanned ? { syncedHeight: LOANS.syncedHeight } : undefined,
        isFetching: false,
        isError: failed,
        error: failed ? new Error('The indexer did not answer.') : null,
        refetch: noop,
      }}
      totals={scanned && !empty ? totals : undefined}
      hasCards={!empty}
    >
      <NewProposalCard
        {...NEW_PROPOSAL}
        action={button('Broadcast again', 'secondary')}
        txUrl={getTxExplorerUrl(NEW_PROPOSAL_TXID)}
      />
      {scanned && (
        <>
          <LoanCard
            card={card({ kind: 'accepted' }, accepted)}
            action={button(
              borrowerActions(
                loanAmounts(accepted.terms.principal, accepted.terms.repayment, PAIR.principal),
              ).labels.claimPrincipal,
              'primary',
            )}
            note={undefined}
            isProcessing={false}
          />
          <LoanCard
            card={card(activeStatus, active, {
              loan: activeLoan,
              collateral:
                activeLoan === undefined
                  ? NOT_READ
                  : {
                      kind: 'known',
                      left: active.held,
                      released: active.terms.collateral - active.held,
                    },
            })}
            action={
              saved
                ? { kind: 'link', to: REPAY_PATH, label: 'Broadcast again', variant: 'secondary' }
                : { kind: 'link', to: REPAY_PATH, label: repayLabel, variant: 'primary' }
            }
            note={saved ? 'Your transaction was signed but not broadcast.' : undefined}
            isProcessing={false}
            messages={<FixtureMessages count={active.messages} />}
          />
          <LoanCard
            card={card({ kind: 'waiting' }, waiting)}
            action={button(borrowerActions(null).labels.cancel, 'danger-soft')}
            note='You can cancel until the lender accepts.'
            isProcessing={false}
          />
          <LoanCard
            card={card({ kind: 'repaid' }, repaid)}
            action={null}
            note={undefined}
            isProcessing={false}
          />
        </>
      )}
    </MyLoansView>
  )
}
