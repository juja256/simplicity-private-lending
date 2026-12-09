import { type ReactNode, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { useBlockHeight } from '@/api/esplora/hooks'
import { useAmountFormat, useCollateralInput } from '@/areas/amountFormat'
import KeyCheck from '@/components/KeyCheck'
import CreatePrivateOfferModal, {
  type PrivateOfferDraft,
} from '@/components/modals/private/CreatePrivateOfferModal'
import SplitCoinsDialog from '@/components/modals/private/SplitCoinsDialog'
import { borrowLenderPath, isFromDirectory, RoutePath } from '@/constants/routes'
import { useFeeRateSatPerKvb } from '@/hooks/useFeeRate'
import { useKeyCheck } from '@/hooks/useKeyCheck'
import { useKeyedModal } from '@/hooks/useKeyedModal'
import { type PolicyAssetUtxo, usePolicyAssetUtxos } from '@/hooks/usePolicyAssetUtxos'
import { type PairTermsInput, proposalExpiry } from '@/privateLending/lenderTerms'
import { type CoinNotice, proposeCoinNotice, splitOffer } from '@/privateLending/splitCoins'
import { creationCoinsProblem, creationMaxCollateral } from '@/privateLending/wallet'
import type { PrivateLendingWasm } from '@/privateLending/wasm'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'

import { type ChooseLenderState, LendersPendingView } from './ChooseLenderPage'
import {
  dateAfterBlocks,
  editProposalForm,
  formatDay,
  openProposalForm,
  outsiderFigures,
  proposalHints,
  proposalOfForm,
  roundedUpApr,
  summaryFigures,
  walletCollateralError,
} from './proposalForm'
import { type OpenedEntry, type ProposeEntry, proposeEntry } from './proposeEntry'
import { draftLender, proposeSend } from './proposeSend'
import ProposeView, { type ProposeLender, ProposePending, ProposeSkeleton } from './ProposeView'
import { type Lender, PAIR, useLenders } from './useLenders'
import { useProposalFormState } from './useProposalFormState'

const NO_COIN_NOTICE: CoinNotice = { kind: 'none' }

const coinValue = (coin: PolicyAssetUtxo) => coin.value

interface ProposalFormPageProps {
  wasm: PrivateLendingWasm
  /** Path 1's lender, with the key check's slot and where it allows a send; or path 2's key. */
  target:
    | {
        path: 'directory'
        lender: Lender
        keySendTo: string | null
        /** The key check's field is empty: it offers its tick. */
        keyTick: boolean
        keyCheck: ReactNode
      }
    | { path: 'pasted'; entry: Extract<ProposeEntry, { kind: 'pasted' }> }
  /**
   * Called as the creation dialog or the split's opens (true) and closes (false): the page keeps
   * the entry the dialog was opened on meanwhile, so no refetch redirects or unmounts the running
   * transaction.
   */
  onDialogChange: (open: boolean) => void
}

/**
 * The proposal to one key: the form within the lender's terms, or within the app-wide limits for
 * a key without terms, and the send panel. Where the proposal goes is `proposeSend`'s `sendTo`
 * alone: on path 1 the key the check allowed, on path 2 the route's. The coins are picked again,
 * after a wallet sync, when the proposal is built.
 */
function ProposalFormPage({ wasm, target, onDialogChange }: ProposalFormPageProps) {
  const navigate = useNavigate()
  const { data: tipHeight, dataUpdatedAt: tipReadAt } = useBlockHeight()
  const { utxos: coins, isLoading: coinsLoading } = usePolicyAssetUtxos(true)
  const feeRate = useFeeRateSatPerKvb(true)
  const { privateTxs, privateTxsLoaded } = usePendingTransactions()
  const { modal, isOpen, open, close } = useKeyedModal<PrivateOfferDraft>()
  const split = useKeyedModal<true>()
  const [openedAt] = useState(() => Date.now())

  const directory = target.path === 'directory'
  const pair: PairTermsInput | null = directory ? target.lender.pair : (target.entry.pair ?? null)
  const entryPubkey = directory ? target.lender.pubkey : target.entry.pubkey

  // The collateral is typed, and every amount written, in the Balance unit the wallet menu chose.
  const fmt = useAmountFormat()
  const collateralInput = useCollateralInput()
  const [state, setState] = useProposalFormState(
    () => openProposalForm(wasm, pair, PAIR, collateralInput),
    collateralInput,
  )
  const [message, setMessage] = useState('')
  const { form } = state
  // The page shows what the fields make; the message field shows its own error, and a message
  // that does not fit leaves nothing to send.
  const { proposal, errors } = proposalOfForm(wasm, pair, PAIR, state, fmt)
  const toSend = proposalOfForm(wasm, pair, PAIR, state, fmt, message).proposal

  // Advisory only: the build syncs the wallet and picks the coins again. The coins are read again
  // whenever the wallet refreshes, so the form unlocks once a split's coins count.
  const coinNotice = coinsLoading ? NO_COIN_NOTICE : proposeCoinNotice(coins.length, privateTxs)
  const coinProblem =
    coinsLoading || coinNotice.kind !== 'none'
      ? null
      : creationCoinsProblem(coins, coinValue, proposal?.collateral ?? 1n, feeRate)
  // "You lock" above what the coins can lock says so, by the same rule; with too few coins, only
  // that the wallet holds less. While a split is on its way the confirmed coins are about to
  // change, and its notice speaks.
  const collateralError = walletCollateralError(
    state,
    errors,
    coinsLoading || coinNotice.kind === 'splitting'
      ? null
      : {
          holds: coins.reduce((sum, coin) => sum + coin.value, 0n),
          canLock: creationMaxCollateral(coins, coinValue, feeRate),
        },
    fmt,
  )
  // The same rule's notice, unless "You lock" already says it, with the figures.
  const shownCoinProblem = collateralError === null ? coinProblem : null
  const canSplit = privateTxsLoaded && splitOffer(privateTxs).kind !== 'wait'
  // A signed creation that was not broadcast must be sent or discarded first: a new build could
  // spend the same coins.
  const hasUnsentCreation = privateTxs.some(
    record => record.kind === 'private_create_offer' && record.broadcastStatus === 'built',
  )

  const { sendTo, blocked } = proposeSend({
    path: target.path,
    keySendTo: directory ? target.keySendTo : null,
    entryPubkey,
    hasProposal: toSend !== null,
    tipHeight,
    coinsLoading,
    fewCoins: coinNotice.kind !== 'none',
    coinProblem,
    hasUnsentCreation,
  })

  const send = () => {
    if (blocked !== null || sendTo === null || toSend === null) return
    onDialogChange(true)
    open({
      // Only where the gate allows: never a key read from the directory on its own. The name is
      // the verified entry's: path 1's lender, or path 2's entry.
      lender: draftLender(sendTo, directory ? target.lender : target.entry, wasm),
      collateralAmount: toSend.collateral,
      principalAmount: toSend.principal,
      repaymentAmount: toSend.repayment,
      termDays: toSend.days,
      loanExpirationTime: proposalExpiry(tipHeight, toSend.days),
      ...(toSend.message === undefined ? {} : { message: toSend.message }),
    })
  }

  // The term ends at the expiry the proposal would get now: the days and the margin after the tip,
  // counted from when the tip was read (every 30 s), or from when the page opened until then.
  const repayBy =
    proposal === null
      ? null
      : dateAfterBlocks(
          new Date(tipReadAt > 0 ? tipReadAt : openedAt),
          proposalExpiry(tipHeight, proposal.days) - tipHeight,
        )

  const lender: ProposeLender = directory
    ? {
        path: 'directory',
        name: target.lender.name,
        keyText: target.lender.keyText,
        keyCheck: target.keyCheck,
        keyTick: target.keyTick,
      }
    : {
        path: 'pasted',
        keyText: target.entry.keyText,
        ...(target.entry.name === undefined
          ? {}
          : { entry: { name: target.entry.name, hasTerms: target.entry.pair !== undefined } }),
        ...(target.entry.unverified ? { unverified: true } : {}),
        ...(target.entry.directoryUnavailable ? { directoryUnavailable: true } : {}),
      }

  return (
    <>
      <ProposeView
        lender={lender}
        pair={PAIR}
        form={form}
        collateralInput={state.collateralInput}
        hints={proposalHints(wasm, pair, PAIR, form.principal, fmt)}
        errors={collateralError === null ? errors : { ...errors, collateral: collateralError }}
        onFieldChange={(field, value) =>
          setState(state => editProposalForm(wasm, pair, PAIR, state, field, value))
        }
        message={message}
        onMessageChange={setMessage}
        summary={
          proposal === null || repayBy === null
            ? null
            : {
                ...summaryFigures(proposal, PAIR, fmt),
                roundedApr: roundedUpApr(wasm, proposal, fmt),
                repayBy: formatDay(repayBy),
              }
        }
        outsider={outsiderFigures(proposal, state, PAIR, fmt)}
        coinNotice={coinNotice}
        canSplit={canSplit}
        onSplitCoins={() => {
          onDialogChange(true)
          split.open(true)
        }}
        coinProblem={shownCoinProblem}
        hasUnsentCreation={hasUnsentCreation}
        blocked={blocked}
        onSend={send}
      />

      {modal !== null && (
        <CreatePrivateOfferModal
          key={modal.key}
          isOpen={isOpen}
          draft={modal.request}
          onClose={() => {
            close()
            onDialogChange(false)
          }}
          onCreated={() => void navigate(RoutePath.BorrowLoans)}
        />
      )}
      {split.modal !== null && (
        <SplitCoinsDialog
          key={split.modal.key}
          isOpen={split.isOpen}
          onClose={() => {
            split.close()
            onDialogChange(false)
          }}
        />
      )}
    </>
  )
}

/**
 * Path 1: the key check against the listed lender's key, whose `sendTo` is the only key a
 * proposal may go to. The hook lives here, so it runs only on path 1. "Propose to the key you
 * pasted instead" opens path 2 with that key, unmarked.
 */
function DirectoryProposal({
  wasm,
  lender,
  ownKey,
  onDialogChange,
}: {
  wasm: PrivateLendingWasm
  lender: Lender
  ownKey: string | undefined
  onDialogChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const { input, dispatch, view } = useKeyCheck({
    expectedPubkey: lender.pubkey,
    ownPubkey: ownKey,
    codec: wasm,
  })
  return (
    <ProposalFormPage
      wasm={wasm}
      onDialogChange={onDialogChange}
      target={{
        path: 'directory',
        lender,
        keySendTo: view.sendTo,
        keyTick: view.state === 'empty',
        keyCheck: (
          <KeyCheck
            lenderName={lender.name}
            input={input}
            view={view}
            onInput={dispatch}
            onProposeToPasted={keyText => void navigate(borrowLenderPath(keyText))}
          />
        ),
      }}
    />
  )
}

/**
 * The borrower's proposal to the route's key (spec 5.4), its `lk1` text: path 1 when a directory
 * card marked it, with the key check; path 2 otherwise, a pasted key or a lender's link. An old
 * link's 64 hex characters redirect to the `lk1` form; a key that is not valid, the wallet's own,
 * or marked but no longer a listed lender goes back to the lender list with a note, though never
 * while the creation dialog is open: the page keeps the entry the dialog was opened on until it
 * closes. Each lender and path gets a fresh form and key check: nothing typed or ticked carries
 * over.
 */
export default function ProposalPage() {
  const { lenderKey = '' } = useParams()
  const [searchParams] = useSearchParams()
  const { lenders, ownKey, wasm, pending, entryOf, isHidden } = useLenders()
  // The entry the creation dialog was opened on, while it is open.
  const [opened, setOpened] = useState<OpenedEntry | null>(null)
  const entry = proposeEntry({
    param: lenderKey,
    fromDirectory: isFromDirectory(searchParams),
    codec: wasm,
    pending,
    ownKey,
    lenders,
    entryOf,
    isHidden,
    opened,
  })

  switch (entry.kind) {
    case 'loading':
      return <ProposeSkeleton />
    case 'pending':
      return <ProposePending alert={<LendersPendingView pending={entry.pending} />} />
    case 'redirect': {
      const state: ChooseLenderState | undefined =
        entry.note === undefined ? undefined : { note: entry.note }
      return <Navigate replace to={entry.to} state={state} />
    }
    case 'directory':
      return wasm === undefined ? (
        <ProposeSkeleton />
      ) : (
        <DirectoryProposal
          key={`directory:${entry.lender.pubkey}`}
          wasm={wasm}
          lender={entry.lender}
          ownKey={ownKey}
          onDialogChange={open => setOpened(open ? entry : null)}
        />
      )
    case 'pasted':
      return wasm === undefined ? (
        <ProposeSkeleton />
      ) : (
        <ProposalFormPage
          key={`pasted:${entry.pubkey}`}
          wasm={wasm}
          target={{ path: 'pasted', entry }}
          onDialogChange={open => setOpened(open ? entry : null)}
        />
      )
  }
}
