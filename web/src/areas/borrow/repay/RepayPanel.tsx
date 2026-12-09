import { useId, useState } from 'react'

import { useBlockHeight } from '@/api/esplora/hooks'
import { fetchLatestBlockHeight } from '@/api/esplora/methods'
import { useAmountFormat } from '@/areas/amountFormat'
import Notice from '@/components/Notice'
import PrivateTxPanel from '@/components/tx/PrivateTxPanel'
import UnitText from '@/components/UnitText'
import { NETWORK_CONFIG } from '@/constants/network-config'
import type { AsyncUpdatedPset } from '@/lwk/updatedPset'
import { asBorrowerError } from '@/privateLending/borrowerErrors'
import { loanBorrowerNftOutpoint, unspentCarries, utxoOutpoint } from '@/privateLending/candidate'
import {
  buildPrivateInstallment,
  type InstallmentSummary,
  R2_EXTRA_OUTPUT_AMOUNT,
} from '@/privateLending/flows/installment'
import { buildPrivateRepayment, type RepaymentSummary } from '@/privateLending/flows/repayment'
import { outpointOf } from '@/privateLending/flows/shared'
import type { LoanFigures } from '@/privateLending/hooks/useLoan'
import { type FreshOffer, useOfferExecute } from '@/privateLending/hooks/useOfferExecute'
import { unitsToDecimal } from '@/privateLending/lenderTerms'
import { loadLoan } from '@/privateLending/loan'
import { messageError, messageToSend } from '@/privateLending/messages'
import { borrowerTermEnded, type OpenedOfferItem } from '@/privateLending/offerView'
import {
  checkInstallmentTerm,
  checkSameLoan,
  installmentTraceInputs,
  installmentTraces,
  LOAN_CHANGED_NOTE,
  repayBroadcast,
  type RepayPlan,
  repayPlan,
} from '@/privateLending/repayPlan'
import { INSTALLMENT_WEIGHT_UNITS, REPAY_WEIGHT_UNITS } from '@/privateLending/repayWeights'
import { recordingSent, sentMessagesOf } from '@/privateLending/sentMessages'
import { selectAssetCoins, selectFeeCoins, walletReceiver } from '@/privateLending/wallet'
import { useLwk } from '@/providers/lwk/useLwk'
import { loadPrivateTxsForWallet } from '@/providers/pendingTransactions/storage'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'
import { useWallet } from '@/providers/wallet/useWallet'
import { ErrorHandler } from '@/utils/errorHandler'
import { formatHeight } from '@/utils/format'

import type { PayState } from './repayEntry'
import {
  paymentEffect,
  paymentEyebrow,
  paymentLabel,
  repaySummary,
  shownSavedPayment,
} from './repayFacts'
import { PaymentForm, PaymentHeading, PaymentNotes, SavedPaymentFacts } from './RepayView'

/** Why the panel offers no action now, or null when it may offer one. */
function stateNote(pay: PayState): string | null {
  switch (pay.kind) {
    case 'processing':
      return 'Your transaction waits for its confirmation.'
    case 'waiting':
    case 'blocked':
      return pay.note
    default:
      return null
  }
}

interface RepayPanelProps {
  item: OpenedOfferItem
  /** What the panel may do (`repayEntry`). */
  pay: PayState
  /** The loan's figures once read (`useLoan`): the form's, which a build checks it pays on. */
  loan: LoanFigures | undefined
  /** Why the loan's read failed, kept through its retries (`useReadError`). */
  loanError: Error | undefined
  /** What the panel says while it has no figures (`loanReadNote`): none for a loan that ended. */
  loanRead: 'reading' | 'failed' | null
  /** The lender's verified directory name. */
  lenderName?: string
  /**
   * A transaction ran from this panel: the page keeps the panel, and the panel keeps its
   * transaction form, whatever `pay` says, until "Done" (`onStart`).
   */
  started: boolean
  /** Called as a run starts, a fresh payment or a broadcast again. */
  onStart: () => void
  /** Called on "Done" once the broadcast went through, and once a saved payment is discarded. */
  onDone: () => void
}

/**
 * The borrower repays an accepted loan: an installment of the amount typed, below what the loan
 * still owes, or the full repayment of it, which burns the borrower NFT, pays the rest to the
 * lender and takes the collateral back. Installments are not refunded if the loan is liquidated,
 * so none is paid from the expiry block on (`repayPlan`). The action keeps the name of the link in
 * My loans: "Repay 3,021.40 TEST", or "Pay 1,000 TEST" for an installment. Either payment may
 * carry a private message to the lender, and is recorded with its text, or none, among the
 * messages this browser sent. The transaction runs in the panel (`PrivateTxPanel`): a saved
 * payment is only ever broadcast again, as built, or discarded, and a fresh one is offered only
 * while none is saved (`repayEntry`).
 */
export default function RepayPanel({
  item,
  pay,
  loan,
  loanError,
  loanRead,
  lenderName,
  started,
  onStart,
  onDone,
}: RepayPanelProps) {
  const headingId = useId()
  const { terms } = item
  const { principalAsset } = NETWORK_CONFIG
  const { network } = useLwk()
  const { confirmedBalances, getLendingKey, scriptPubkey } = useWallet()
  const { privateTxs, discardedTxs } = usePendingTransactions()
  const { data: tipHeight } = useBlockHeight()
  const fmt = useAmountFormat()
  const owed = loan?.remaining
  const expiry = terms.loanExpirationTime

  // The amount typed, or null for the default: what the loan still owes.
  const [typed, setTyped] = useState<string | null>(null)
  const [messageText, setMessageText] = useState('')
  const messageRefused = messageError(messageText, 'signed') !== null
  const amountText =
    typed ?? (owed === undefined ? '' : unitsToDecimal(owed, principalAsset.decimals))
  const plan: RepayPlan | undefined =
    owed === undefined
      ? undefined
      : repayPlan({
          remaining: owed,
          amountText,
          decimals: principalAsset.decimals,
          symbol: principalAsset.symbol,
          tipHeight,
          expiry,
          installmentCount: loan?.installments.length ?? 0,
        })
  // A saved transaction is broadcast as it was built: its kind, not the form's plan, decides
  // whether it is an installment, also when it was saved in this panel and its broadcast failed.
  const unsentRecord: PrivateTxRecord | undefined = pay.kind === 'unsent' ? pay.record : undefined
  // The saved payment this panel broadcast again, kept once its record turns `processing`.
  const [sentRecord, setSentRecord] = useState<PrivateTxRecord | undefined>(undefined)
  // A fresh payment ran from this panel: the record it saves mid-run is its own.
  const [freshRun, setFreshRun] = useState(false)
  // The checks follow the record being sent, whoever saved it: an installment's is checked against
  // its term before every broadcast.
  const { installment: isInstallment } = repayBroadcast(
    unsentRecord ?? sentRecord,
    plan,
    tipHeight,
    expiry,
  )
  // What the stepper names and states: a payment saved before this panel's run, or the one it
  // broadcast again; a fresh run keeps its plan's name and rows from start to finish.
  const shownRecord = shownSavedPayment({ unsent: unsentRecord, sent: sentRecord, freshRun })
  // Whether the saved payment may still be sent is the live record's: once sent, nothing is left.
  const { blockedNote: unsentBlockedNote } = repayBroadcast(unsentRecord, plan, tipHeight, expiry)
  const pays = plan?.kind === 'refused' ? undefined : plan?.amount
  // The collateral the loan holds now. The figures are the form's: the build refuses a loan that
  // moved to another output since the form read it, so they are those of the state it builds on.
  const held = loan?.collateral
  const insufficientBalance =
    pays !== undefined && BigInt(confirmedBalances[principalAsset.id] ?? 0) < pays
  // From the expiry block on, as the plan refuses an installment.
  const isExpired = borrowerTermEnded(terms, tipHeight)

  // `utxo` is the unspent loan output. The outpoints come from the indexer, read again now;
  // `loadLoan` walks the loan back on chain to this offer's acceptance, and the builder checks on
  // chain that the borrower NFT comes from a transaction that claimed this offer's principal. Its
  // refusals are shown in the borrower's words (`borrowerErrorText`).
  const buildPayment = async ({
    deps,
    offer,
    candidate,
    utxo,
  }: FreshOffer): Promise<AsyncUpdatedPset<InstallmentSummary | RepaymentSummary>> => {
    if (plan === undefined || plan.kind === 'refused') {
      throw new Error(plan?.message ?? 'The amount this loan still owes is not read yet')
    }
    const lendingKey = await getLendingKey()
    const message = messageToSend(messageText)
    const fresh = await loadLoan(deps, offer, lendingKey, utxoOutpoint(utxo))
    try {
      checkSameLoan(loan?.loanOutpoint, fresh.state.loanOutpoint)
    } catch (error) {
      fresh.state.free()
      throw error
    }
    const freshOwed = fresh.state.remaining
    if (freshOwed === undefined) {
      throw new Error(
        'A payment on this loan does not open with your key, so what it still owes is unknown',
      )
    }
    // The form's plan, again against the loan read now and a fresh tip: the kind it is saved
    // under must be the one built. An installment's builder checks that tip again.
    const freshTip = plan.kind === 'installment' ? await fetchLatestBlockHeight() : tipHeight
    const freshPlan = repayPlan({
      remaining: freshOwed,
      amountText,
      decimals: principalAsset.decimals,
      symbol: principalAsset.symbol,
      tipHeight: freshTip,
      expiry,
      installmentCount: fresh.state.installmentCount,
    })
    if (freshPlan.kind === 'refused') throw new Error(freshPlan.message)
    if (freshPlan.kind !== plan.kind || freshPlan.amount !== plan.amount) {
      throw new Error(LOAN_CHANGED_NOTE)
    }
    // The repayment burns the borrower NFT, the only key to an unclaimed principal: it needs the
    // indexer's evidence of the claim, and never falls back to the NFT where the creation put it.
    // After installments, it is at the last one's output 0.
    const borrowerNft = loanBorrowerNftOutpoint(fresh.installmentTxids, item.txid, candidate)
    if (borrowerNft === undefined) {
      throw new Error(
        'The indexer lists no receipt of your principal. Receive it first: once you repay, ' +
          'it can no longer be received.',
      )
    }
    if (offer.opened.principalAsset() !== principalAsset.id) {
      throw new Error(`The loan's principal is not ${principalAsset.symbol}`)
    }
    const coins = deps.walletUtxos()
    // The loan's carries as the indexer lists them: the builders take them only when they are the
    // carries the loan opens on chain.
    const carryOutpoints = unspentCarries(candidate)
    const sent = sentMessagesOf(network, lendingKey.xOnlyPublicKey())
    const sentText = message === undefined ? {} : { text: message }
    const offerTxid = offer.creationTx.txid().toString()
    if (freshPlan.kind === 'full') {
      const principalCoins = selectAssetCoins(
        coins,
        principalAsset.id,
        freshOwed,
        principalAsset.symbol,
      )
      const feeCoins = selectFeeCoins(
        coins,
        deps.assets.policy,
        REPAY_WEIGHT_UNITS,
        deps.feeRate,
        principalCoins,
      )
      const built = await buildPrivateRepayment(deps, offer, fresh, {
        borrowerNftOutpoint: borrowerNft,
        principalCoins,
        feeCoins,
        carryOutpoints,
        collateralReceiver: walletReceiver(deps),
        lendingKey,
        message,
      })
      return recordingSent(built, sent, { offerTxid, phase: 'repayment', ...sentText })
    }
    // An installment derives its key from the loan output, its first wallet input (input 2) and
    // the NFT's receiver script: it never starts from the first input of an earlier installment
    // of this loan saved here (discarded, or failed), which may have reached the network with the
    // same key, and it pays the same amount (the builder checks both: `earlierBuilds`). The saved
    // records are read again now, as another tab may have saved one since this tab loaded its
    // list, and no installment is built if they cannot be read.
    let stored: PrivateTxRecord[]
    try {
      if (scriptPubkey === null) throw new Error('No wallet is connected')
      stored = await loadPrivateTxsForWallet(scriptPubkey)
    } catch (error) {
      throw new Error('Saved payments could not be read; reload the page', { cause: error })
    }
    const saved = [...stored, ...privateTxs, ...discardedTxs]
    const traced = installmentTraceInputs(deps.lwk, saved, fresh.state.loanOutpoint)
    const earlierBuilds = installmentTraces(deps.lwk, saved, fresh.state.loanOutpoint).map(
      record => record.txHex,
    )
    const usable = coins.filter(coin => !traced.has(outpointOf(coin)))
    let principalCoins
    try {
      principalCoins = selectAssetCoins(
        usable,
        principalAsset.id,
        freshPlan.amount,
        principalAsset.symbol,
      )
    } catch (error) {
      if (usable.length === coins.length) throw error
      throw new Error(
        `Your other ${principalAsset.symbol} coins cannot pay this installment: an earlier ` +
          'installment of this loan that did not go through started from one of them, and a ' +
          'new one must not. Repay in full, or ' +
          `send your ${principalAsset.symbol} to your own address first.`,
        { cause: error },
      )
    }
    // the fee, and R2's output when the installment releases nothing
    const feeCoins = selectFeeCoins(
      coins,
      deps.assets.policy,
      INSTALLMENT_WEIGHT_UNITS,
      deps.feeRate,
      principalCoins,
      R2_EXTRA_OUTPUT_AMOUNT,
    )
    // The loan's next installment, which the builder signs the message for.
    const installment = fresh.state.installmentCount + 1
    const built = await buildPrivateInstallment(deps, offer, fresh, {
      amount: freshPlan.amount,
      borrowerNftOutpoint: borrowerNft,
      principalCoins,
      feeCoins,
      carryOutpoints,
      earlierBuilds,
      lendingKey,
      tipHeight: freshTip,
      message,
    })
    return recordingSent(built, sent, { offerTxid, phase: 'installment', installment, ...sentText })
  }
  const build = (fresh: FreshOffer) =>
    buildPayment(fresh).catch((error: unknown) => {
      throw asBorrowerError(error)
    })

  // An installment is sent only before the expiry block, checked again with a fresh tip.
  const beforeBroadcast = isInstallment
    ? async () => checkInstallmentTerm(await fetchLatestBlockHeight(), expiry)
    : undefined

  const execute = useOfferExecute({
    item,
    kind: isInstallment ? 'private_installment' : 'private_repay_offer',
    requires: 'active_offer',
    build,
    beforeBroadcast,
  })

  const total = terms.collateralAmount
  const repayment = terms.repaymentAmount
  const summary = repaySummary(
    {
      unsent: shownRecord !== undefined,
      installment: isInstallment,
      plan,
      owed,
      held,
      total,
      repayment,
    },
    fmt,
  )

  const shownLabel = paymentLabel(plan, terms.principalAmount, principalAsset)
  // The stepper names a saved payment by its record, the one broadcast again included.
  const eyebrow = paymentEyebrow(
    { saved: shownRecord, plan, owed },
    terms.principalAmount,
    principalAsset,
  )

  const heading = <PaymentHeading id={headingId} />
  // The form shows for a fresh payment or a saved one, and stays once a run started: its stepper
  // and "Done" must not vanish when the payment confirms mid-run.
  const showForm = started || pay.kind === 'ready' || pay.kind === 'unsent'
  const note = stateNote(pay)

  const form = (
    <div className='flex flex-col gap-4'>
      {loan === undefined ? (
        // A loan that ended has no figures here: the note under the form says why, never "Reading
        // the loan…".
        loanRead === 'failed' && loanError !== undefined ? (
          <Notice role='alert'>
            The loan could not be read: {ErrorHandler.describe(asBorrowerError(loanError))}
          </Notice>
        ) : loanRead === null ? null : (
          <p role='status' className='text-muted text-sm'>
            Reading the loan…
          </p>
        )
      ) : owed === undefined ? (
        <Notice>
          A payment on this loan does not open with your key, so what it still owes is unknown and
          the app cannot repay it.
        </Notice>
      ) : (
        <PaymentForm
          lenderName={lenderName}
          amount={amountText}
          onAmountChange={setTyped}
          unit={principalAsset.symbol}
          amountError={plan?.kind === 'refused' ? plan.message : undefined}
          owed={fmt.principal(owed)}
          onAllOwed={() => setTyped(null)}
          plan={plan === undefined || plan.kind === 'refused' ? null : plan.kind}
          effect={
            plan === undefined ? [] : paymentEffect({ plan, owed, held, total, repayment }, fmt)
          }
          notices={
            insufficientBalance ? (
              <Notice>
                Your confirmed {principalAsset.symbol} balance is too low: you pay{' '}
                <UnitText>{fmt.principal(pays ?? 0n)}</UnitText>.
              </Notice>
            ) : (
              isExpired && (
                <Notice>
                  The term ended at block {formatHeight(expiry)}. The lender can take your
                  collateral at any time; until then you can still repay in full.
                </Notice>
              )
            )
          }
          message={messageText}
          onMessageChange={setMessageText}
        />
      )}
      {note !== null && <p className='text-muted text-sm'>{note}</p>}
    </div>
  )

  return (
    <section aria-labelledby={headingId} className='flex flex-col gap-4'>
      {showForm ? (
        <>
          <PrivateTxPanel
            heading={heading}
            onDone={onDone}
            label={shownLabel}
            eyebrow={eyebrow}
            summary={summary}
            // A fresh payment never starts beside a saved one, nor while the page offers none.
            disabled={
              pays === undefined || insufficientBalance || messageRefused || pay.kind !== 'ready'
            }
            // Read once, when the form mounts: the page mounts it once this browser's saved
            // transactions are loaded (`repayEntry`).
            unsentTx={unsentRecord}
            execute={() => {
              setFreshRun(true)
              onStart()
              return execute()
            }}
            beforeBroadcast={async () => {
              // A broadcast again runs no `execute`: it starts here, the full repayment's too,
              // which has no check before its broadcast.
              onStart()
              if (unsentRecord !== undefined) setSentRecord(unsentRecord)
              await beforeBroadcast?.()
            }}
            unsentBlockedNote={unsentBlockedNote}
            notice={form}
          >
            {/* What the saved payment pays, while the form gives way to it: a fresh run's own
                record, if its broadcast failed, is stated by its plan. */}
            {(shownRecord !== undefined || unsentRecord !== undefined) && (
              <SavedPaymentFacts rows={summary} />
            )}
          </PrivateTxPanel>
          <PaymentNotes lenderName={lenderName} installment={isInstallment} />
        </>
      ) : (
        <>
          {heading}
          {note !== null && (
            <p role='status' className='text-muted text-sm'>
              {note}
            </p>
          )}
        </>
      )}
    </section>
  )
}
