// Propose on the canvas's figures, with a static send panel. `/dev/borrow/propose` is path 1 with
// the pasted key matching; `?empty`, `?different` and `?invalid` show the key check's other states.
// `/dev/borrow/propose-key` is path 2 with a key that is not in the directory; `?entry` gives the
// key a listed name with terms, `?entry-without-terms` one without, and `?unverified` an entry that
// does not verify. `?blank` opens either form empty, with no proposal to sum up. `?few` shows
// either form for a wallet with 2 coins, with "Split coins", and `?splitting` while a split
// confirms; both keep "Lock collateral and send" disabled, as the page does. `?low-balance` gives
// either a wallet of 0.0020214 L-BTC, below the collateral typed: in five coins after a split,
// which can lock 0.0019814 L-BTC, or with `?few` in two (battle-test finding F8). On path 2 without
// terms, `?rounds-up` proposes 0.00002 USDt for 7 days at 5 %, whose interest rounds up to 5.21 %,
// and `?rounds-up-far` 0.00001 USDt for 1 day at 5 %, to 36.5 %, with the warning: testnet's 2 TEST
// and 1 TEST at 3 decimals (battle-test finding F2). The hints, the errors, the summary and what
// everyone else sees come from the page's rules (`proposalHints`, `proposalOfForm`,
// `summaryFigures`, `roundedUpApr`, `outsiderFigures`, `walletCollateralError`) on the real wasm,
// as the page makes them, with the collateral typed and written in the Balance unit the wallet menu
// chose.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { FALLBACK_FEE_RATE_SAT_PER_KVB } from '@/api/esplora/fee'
import {
  dateAfterBlocks,
  editProposalForm,
  formatDay,
  outsiderFigures,
  proposalHints,
  proposalOfForm,
  roundedUpApr,
  summaryFigures,
  walletCollateralError,
} from '@/areas/borrow/proposalForm'
import { proposeSend } from '@/areas/borrow/proposeSend'
import type { ProposeLender } from '@/areas/borrow/ProposeView'
import ProposeView, { ProposeSkeleton } from '@/areas/borrow/ProposeView'
import { useProposalFormState } from '@/areas/borrow/useProposalFormState'
import KeyCheck from '@/components/KeyCheck'
import type { KeyCheckEvent, KeyCheckInput, KeyCheckView } from '@/privateLending/keyCheck'
import { type PairTermsInput, proposalExpiry } from '@/privateLending/lenderTerms'
import type { ProposalForm } from '@/privateLending/proposalCheck'
import type { CoinNotice } from '@/privateLending/splitCoins'
import { creationCoinsProblem, creationMaxCollateral } from '@/privateLending/wallet'
import { getPrivateLendingWasm, type PrivateLendingWasm } from '@/privateLending/wasm'

import {
  FIXTURE_PAIR as PAIR,
  FIXTURE_REVIEW,
  useFixtureCollateralInput,
  useFixtureFormat,
} from '../lender/fixtures'
import { FIXTURE_DIRECTORY, FIXTURE_PROPOSE } from './fixtures'

const { directory, pasted } = FIXTURE_PROPOSE
const EMPTY_FORM: ProposalForm = { principal: '', days: '', collateral: '', aprPercent: '' }
/** Acme's key with its last character changed: not a valid key. */
const MISTYPED_KEY = `${directory.keyText.slice(0, -1)}q`
/** The fixture's stand-in for the directory's key, where the check lets a proposal go. */
const DIRECTORY_SEND_TO = 'directory'
/** The tip and the time the fixture's proposal is seen at, as the page reads them. */
const TIP = FIXTURE_REVIEW.tipHeight
const NOW = FIXTURE_DIRECTORY.now
/** Acme Capital's terms (path 1), and Northwind Bank's, the key's with `?entry` (path 2). */
const [ACME_TERMS, NORTHWIND_TERMS] = FIXTURE_DIRECTORY.lenders.map(lender => lender.terms)
/**
 * Path 2's figures whose interest rounds up to a higher APR (`?rounds-up`, `?rounds-up-far`):
 * 2,000 and 1,000 base units, as testnet's 2 TEST and 1 TEST, for 7 days and for 1 day at 5 %.
 */
const ROUNDS_UP = { principal: '0.00002', days: '7', collateral: 100_000n, aprPercent: '5' }
const ROUNDS_UP_FAR = { principal: '0.00001', days: '1', collateral: 100_000n, aprPercent: '5' }
/**
 * The wallet's confirmed L-BTC coins with `?low-balance`, 202,140 sats in all: after a split, four
 * of 2,000 sats and the rest; with `?few`, two. At testnet's usual fee rate.
 */
const LOW_BALANCE_COINS = [2_000n, 2_000n, 2_000n, 2_000n, 194_140n]
const LOW_BALANCE_FEW_COINS = [2_140n, 200_000n]
const FEE_RATE = FALLBACK_FEE_RATE_SAT_PER_KVB
const coinValue = (coin: bigint) => coin

/** What the key check shows for `input`, as `useKeyCheck` would, without the wasm. */
function fixtureKeyView(input: KeyCheckInput): KeyCheckView {
  const value = input.value.replace(/\s/gu, '')
  if (value === '') return { state: 'empty', sendTo: input.anywayFor }
  if (value === directory.keyText) return { state: 'match', sendTo: DIRECTORY_SEND_TO }
  if (value === directory.otherKeyText) {
    return { state: 'different', sendTo: null, pastedKeyText: value }
  }
  return { state: 'invalid', sendTo: null }
}

/** The loan rules, loaded once, as the page has them before it opens the form. */
function useFixtureWasm(): PrivateLendingWasm | null {
  const [wasm, setWasm] = useState<PrivateLendingWasm | null>(null)
  useEffect(() => {
    let live = true
    void getPrivateLendingWasm().then(loaded => {
      if (live) setWasm(loaded)
    })
    return () => {
      live = false
    }
  }, [])
  return wasm
}

/**
 * The form and message, and what the page shows of them under `pair` (null: no terms): the canvas's
 * figures, the collateral (base units) typed in the unit "You lock" takes, or empty with `?blank`.
 * Edits and a switch of the unit follow the page's rules (`editProposalForm`,
 * `useProposalFormState`).
 */
function useFixtureForm(
  wasm: PrivateLendingWasm,
  pair: PairTermsInput | null,
  figures: Omit<ProposalForm, 'collateral'> & { collateral: bigint },
) {
  const [params] = useSearchParams()
  const blank = params.has('blank')
  const coinNotice: CoinNotice = params.has('few')
    ? { kind: 'few', have: 2 }
    : params.has('splitting')
      ? { kind: 'splitting' }
      : { kind: 'none' }
  const fmt = useFixtureFormat()
  const collateralInput = useFixtureCollateralInput()
  const [state, setState] = useProposalFormState(() => {
    if (blank) return { form: EMPTY_FORM, typedCollateral: null, collateralInput }
    const collateral = collateralInput.text(figures.collateral)
    return { form: { ...figures, collateral }, typedCollateral: collateral, collateralInput }
  }, collateralInput)
  const [message, setMessage] = useState('')
  const { form } = state
  const { proposal, errors } = proposalOfForm(wasm, pair, PAIR, state, fmt)
  const toSend = proposalOfForm(wasm, pair, PAIR, state, fmt, message).proposal
  // The page's coin rules over the fixture's wallet, with `?low-balance`; without, it pays.
  const coins = params.has('low-balance')
    ? coinNotice.kind === 'none'
      ? LOW_BALANCE_COINS
      : LOW_BALANCE_FEW_COINS
    : null
  const coinProblem =
    coins === null || coinNotice.kind !== 'none'
      ? null
      : creationCoinsProblem(coins, coinValue, proposal?.collateral ?? 1n, FEE_RATE)
  const collateralError = walletCollateralError(
    state,
    errors,
    coins === null || coinNotice.kind === 'splitting'
      ? null
      : {
          holds: coins.reduce((sum, coin) => sum + coin, 0n),
          canLock: creationMaxCollateral(coins, coinValue, FEE_RATE),
        },
    fmt,
  )
  return {
    hasProposal: toSend !== null,
    fewCoins: coinNotice.kind !== 'none',
    coinProblem,
    view: {
      form,
      collateralInput: state.collateralInput,
      onFieldChange: (field: keyof ProposalForm, value: string) =>
        setState(current => editProposalForm(wasm, pair, PAIR, current, field, value)),
      message,
      onMessageChange: setMessage,
      hints: proposalHints(wasm, pair, PAIR, form.principal, fmt),
      errors: collateralError === null ? errors : { ...errors, collateral: collateralError },
      summary:
        proposal === null
          ? null
          : {
              ...summaryFigures(proposal, PAIR, fmt),
              roundedApr: roundedUpApr(wasm, proposal, fmt),
              repayBy: formatDay(
                dateAfterBlocks(new Date(NOW), proposalExpiry(TIP, proposal.days) - TIP),
              ),
            },
      outsider: outsiderFigures(proposal, state, PAIR, fmt),
      coinNotice,
      canSplit: true,
      onSplitCoins: () => undefined,
      coinProblem: collateralError === null ? coinProblem : null,
      hasUnsentCreation: false,
      onSend: () => undefined,
    },
  }
}

/** What blocks sending, by the page's rule, with the fixture's coins and tip all ready. */
function fixtureBlock(
  path: 'directory' | 'pasted',
  keySendTo: string | null,
  {
    hasProposal,
    fewCoins,
    coinProblem,
  }: { hasProposal: boolean; fewCoins: boolean; coinProblem: string | null },
) {
  return proposeSend({
    path,
    keySendTo,
    entryPubkey: DIRECTORY_SEND_TO,
    hasProposal,
    tipHeight: TIP,
    coinsLoading: false,
    fewCoins,
    coinProblem,
    hasUnsentCreation: false,
  }).blocked
}

/** Path 1: a proposal to Acme Capital, from its directory card. */
function DirectoryProposal({ wasm }: { wasm: PrivateLendingWasm }) {
  const [params] = useSearchParams()
  const { view: form, ...sending } = useFixtureForm(wasm, ACME_TERMS, directory.form)
  const [input, setInput] = useState<KeyCheckInput>(() => ({
    value: params.has('empty')
      ? ''
      : params.has('different')
        ? directory.otherKeyText
        : params.has('invalid')
          ? MISTYPED_KEY
          : directory.keyText,
    anywayFor: null,
  }))
  const view = fixtureKeyView(input)
  const onInput = (event: KeyCheckEvent) =>
    setInput(current =>
      event.type === 'input'
        ? { value: event.value, anywayFor: null }
        : {
            ...current,
            anywayFor: event.checked && current.value.trim() === '' ? DIRECTORY_SEND_TO : null,
          },
    )

  return (
    <ProposeView
      lender={{
        path: 'directory',
        name: directory.name,
        keyText: directory.keyText,
        keyTick: view.state === 'empty',
        keyCheck: (
          <KeyCheck
            lenderName={directory.name}
            input={input}
            view={view}
            onInput={onInput}
            onProposeToPasted={() => undefined}
          />
        ),
      }}
      pair={PAIR}
      {...form}
      blocked={fixtureBlock('directory', view.sendTo, sending)}
    />
  )
}

/** Path 2: a proposal to the key the borrower pasted, or a lender's link. */
function PastedProposal({ wasm }: { wasm: PrivateLendingWasm }) {
  const [params] = useSearchParams()
  const entry = params.has('entry')
    ? { name: 'Northwind Bank', hasTerms: true }
    : params.has('entry-without-terms')
      ? { name: 'Lookalike Capital', hasTerms: false }
      : undefined
  const lender: ProposeLender = {
    path: 'pasted',
    keyText: pasted.keyText,
    ...(entry === undefined ? {} : { entry }),
    ...(entry === undefined && params.has('unverified') ? { unverified: true } : {}),
  }
  const { view: form, ...sending } = useFixtureForm(
    wasm,
    entry?.hasTerms ? NORTHWIND_TERMS : null,
    params.has('rounds-up-far') ? ROUNDS_UP_FAR : params.has('rounds-up') ? ROUNDS_UP : pasted.form,
  )

  return (
    <ProposeView
      lender={lender}
      pair={PAIR}
      {...form}
      blocked={fixtureBlock('pasted', null, sending)}
    />
  )
}

export function ProposeFixture() {
  const wasm = useFixtureWasm()
  return wasm === null ? <ProposeSkeleton /> : <DirectoryProposal wasm={wasm} />
}

export function ProposeKeyFixture() {
  const wasm = useFixtureWasm()
  return wasm === null ? <ProposeSkeleton /> : <PastedProposal wasm={wasm} />
}
