import { useId, useState } from 'react'

import { useBlockHeight } from '@/api/esplora/hooks'
import { fetchLatestBlockHeight } from '@/api/esplora/methods'
import { useAmountFormat } from '@/areas/amountFormat'
import Notice from '@/components/Notice'
import PrivateTxPanel from '@/components/tx/PrivateTxPanel'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { ACCEPT_WEIGHT_UNITS } from '@/privateLending/actionWeights'
import { buildPrivateAcceptance } from '@/privateLending/flows/acceptance'
import { type FreshOffer, useOfferExecute } from '@/privateLending/hooks/useOfferExecute'
import { messageError, messageToSend } from '@/privateLending/messages'
import {
  canStillAccept,
  checkStillAcceptable,
  type OpenedOfferItem,
  TERM_PASSED_NOTE,
} from '@/privateLending/offerView'
import type { TermsVerdict } from '@/privateLending/proposalCheck'
import { recordingSent, sentMessagesOf } from '@/privateLending/sentMessages'
import { selectAssetCoins, selectFeeCoins, walletReceiver } from '@/privateLending/wallet'
import { useLwk } from '@/providers/lwk/useLwk'
import { useWallet } from '@/providers/wallet/useWallet'
import { GROUP_LOCALE } from '@/utils/decimalText'

import type { AcceptState } from './reviewEntry'
import { signerNote } from './reviewFacts'
import { AcceptFacts, AcceptNotes, OutsideTermsCheck, ReplyField } from './ReviewView'

/** Why the panel offers no action now, or null when it may offer one. */
function stateNote(accept: AcceptState): string | null {
  switch (accept.kind) {
    case 'processing':
      return 'Your transaction waits for its confirmation.'
    case 'waiting':
    case 'closed':
      return accept.note
    default:
      return null
  }
}

interface AcceptPanelProps {
  item: OpenedOfferItem
  /** What the panel may do (`reviewEntry`). */
  accept: AcceptState
  /**
   * The proposal against the lender's own verified terms (`checkAgainstTerms`); undefined until
   * the terms and the creation's block are known. Acceptance waits for it.
   */
  verdict: TermsVerdict | undefined
  /**
   * A transaction ran from this panel: the page keeps the panel, and the panel keeps its
   * transaction form, whatever `accept` says, until "Done" (`onStart`).
   */
  started: boolean
  /** Called as a run starts, a fresh acceptance or a broadcast again. */
  onStart: () => void
  /** Called on "Done" once the broadcast went through, and once a saved acceptance is discarded. */
  onDone: () => void
}

/**
 * The lender accepts a pending offer: it pays the principal, locked to the borrower NFT, and
 * receives the lender NFT at its wallet address. A proposal outside the lender's terms, or one
 * that could not be checked against them, lists why, and is accepted only once the lender ticks
 * "Accept outside my terms". The lender may add a private reply to the borrower, which the
 * principal output carries; the acceptance is recorded with its text, or none, among the
 * messages this browser sent. The transaction runs in the panel (`PrivateTxPanel`): a saved
 * acceptance is only ever broadcast again, or discarded once its term passed.
 */
export default function AcceptPanel({
  item,
  accept,
  verdict,
  started,
  onStart,
  onDone,
}: AcceptPanelProps) {
  const headingId = useId()
  const { terms } = item
  // The verdict the lender ticked "Accept outside my terms" for: a tick holds only while the
  // reasons it was given for are the ones shown, as the live verdict may change under it.
  const [tickedFor, setTickedFor] = useState<string | null>(null)
  const [messageText, setMessageText] = useState('')
  const { principalAsset } = NETWORK_CONFIG
  const { network } = useLwk()
  const { confirmedBalances, getLendingKey, signerType } = useWallet()
  const fmt = useAmountFormat()
  const { data: tipHeight } = useBlockHeight()

  const balance = BigInt(confirmedBalances[principalAsset.id] ?? 0)
  const insufficientBalance = balance < terms.principalAmount
  const verdictKey = verdict === undefined ? null : JSON.stringify(verdict)
  const acceptOutside = verdictKey !== null && tickedFor === verdictKey
  const needsTick = verdict !== undefined && verdict.kind !== 'within' && !acceptOutside
  const messageRefused = messageError(messageText, 'signed') !== null

  // The acceptance sets no lock time and the covenant does not check the expiry: the tip, read
  // fresh, is checked before the build and again before any broadcast, a retry's included.
  const checkTerm = async () => checkStillAcceptable(terms, await fetchLatestBlockHeight())
  // A saved acceptance whose term passed can only be discarded: `checkTerm` would refuse it.
  const unsentBlockedNote =
    tipHeight > 0 && !canStillAccept(terms, tipHeight) ? TERM_PASSED_NOTE : null

  // The indexer must still list the pending offer unspent (`requires`); the builder spends output
  // 3 of the creation the gate verified.
  const build = async ({ deps, offer }: FreshOffer) => {
    await checkTerm()
    if (offer.opened.principalAsset() !== principalAsset.id) {
      throw new Error(`The offer's principal is not ${principalAsset.symbol}`)
    }
    const coins = deps.walletUtxos()
    const principalCoins = selectAssetCoins(
      coins,
      principalAsset.id,
      offer.opened.principalAmount(),
      principalAsset.symbol,
    )
    const feeCoins = selectFeeCoins(
      coins,
      deps.assets.policy,
      ACCEPT_WEIGHT_UNITS,
      deps.feeRate,
      principalCoins,
    )
    const lendingKey = await getLendingKey()
    const message = messageToSend(messageText)
    const sent = sentMessagesOf(network, lendingKey.xOnlyPublicKey())
    const built = await buildPrivateAcceptance(deps, offer, {
      principalCoins,
      feeCoins,
      lenderNftReceiver: walletReceiver(deps),
      lendingKey,
      message,
    })
    return recordingSent(built, sent, {
      offerTxid: offer.creationTx.txid().toString(),
      phase: 'acceptance',
      ...(message === undefined ? {} : { text: message }),
    })
  }
  const execute = useOfferExecute({
    item,
    kind: 'private_accept_offer',
    requires: 'pending_offer',
    build,
    beforeBroadcast: checkTerm,
  })

  const summary = [
    { label: 'Collateral', value: fmt.collateral(terms.collateralAmount) },
    { label: 'Principal you lend', value: fmt.principal(terms.principalAmount) },
    { label: 'Repayment', value: fmt.principal(terms.repaymentAmount) },
    { label: 'Interest', value: fmt.principal(terms.interest) },
    { label: 'Expiry block', value: `#${terms.loanExpirationTime}` },
  ]

  const heading = (
    <h2 id={headingId} className='font-display text-section font-semibold'>
      Accept
    </h2>
  )
  const facts = (
    <AcceptFacts
      lend={fmt.principal(terms.principalAmount)}
      have={fmt.principal(balance)}
      dueBy={`block ${terms.loanExpirationTime.toLocaleString(GROUP_LOCALE)}`}
    />
  )
  // The form shows for a fresh acceptance or a saved one, and stays once a run started: its
  // stepper and "Done" must not vanish when the acceptance confirms mid-run.
  const showForm = started || accept.kind === 'ready' || accept.kind === 'unsent'
  const note = stateNote(accept)

  return (
    <section aria-labelledby={headingId} className='flex flex-col gap-4'>
      {showForm ? (
        <>
          <PrivateTxPanel
            heading={heading}
            onDone={onDone}
            label='Accept and lend'
            eyebrow='Accept and lend'
            summary={summary}
            disabled={
              accept.kind !== 'ready' ||
              verdict === undefined ||
              needsTick ||
              insufficientBalance ||
              messageRefused
            }
            // Read once, when the form mounts: the page mounts it once this browser's saved
            // transactions are loaded (`reviewEntry`).
            unsentTx={accept.kind === 'unsent' ? accept.record : undefined}
            execute={() => {
              onStart()
              return execute()
            }}
            beforeBroadcast={() => {
              // A broadcast again runs no `execute`: it starts here.
              onStart()
              return checkTerm()
            }}
            unsentBlockedNote={unsentBlockedNote}
            notice={
              <div className='flex flex-col gap-4'>
                {verdict === undefined ? (
                  <p role='status' className='text-muted text-sm'>
                    Waiting for the check against your terms.
                  </p>
                ) : (
                  verdict.kind !== 'within' && (
                    <OutsideTermsCheck
                      verdict={verdict}
                      isSelected={acceptOutside}
                      onChange={ticked => setTickedFor(ticked ? verdictKey : null)}
                    />
                  )
                )}
                {insufficientBalance && (
                  <Notice>
                    Your confirmed {principalAsset.symbol} balance is too low to lend this
                    principal.
                  </Notice>
                )}
                {note !== null && <p className='text-muted text-sm'>{note}</p>}
                <ReplyField value={messageText} onChange={setMessageText} />
              </div>
            }
          >
            {facts}
          </PrivateTxPanel>
          {/* Only a fresh acceptance is signed: a saved one is broadcast again as signed. */}
          <AcceptNotes signerNote={accept.kind === 'ready' ? signerNote(signerType) : undefined} />
        </>
      ) : (
        <>
          {heading}
          {facts}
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
