// The Frosted system's components in their variants, for checking a theme or a change by eye and
// with `scripts/screens.ts`. Registered only in development (App.tsx), so builds hold neither the
// page nor its path.
import { type ReactNode, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { useAmountFormat } from '@/areas/amountFormat'
import LogoLockup, { HeaderLogo } from '@/components/brand/LogoLockup'
import DetailsPanel from '@/components/DetailsPanel'
import Figure from '@/components/Figure'
import CheckIcon from '@/components/icons/CheckIcon'
import KeyCheck from '@/components/KeyCheck'
import LendingKey from '@/components/LendingKey'
import PrivateTxShell from '@/components/modals/private/PrivateTxShell'
import { SplitCoinsView, type SplitShownPlan } from '@/components/modals/private/SplitCoinsDialog'
import { OfferStatusChip } from '@/components/OfferStatusChip'
import OutsiderView from '@/components/OutsiderView'
import PrivacyTag from '@/components/PrivacyTag'
import StatusPill from '@/components/StatusPill'
import TermsBar from '@/components/TermsBar'
import ThemeSwitch from '@/components/ThemeSwitch'
import { getStandardTransactionSteps } from '@/components/TransactionStepper/transactionSteps'
import PrivateTxPanel from '@/components/tx/PrivateTxPanel'
import { UiButton } from '@/components/ui/UiButton'
import { UiTextField } from '@/components/ui/UiTextField'
import { WalletCoinsRow } from '@/components/WalletCoins'
import { disconnectOffer } from '@/components/walletMenu'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { useKeyCheck } from '@/hooks/useKeyCheck'
import {
  maxPrincipalPerCollateralFromDisplay,
  type PairTermsInput,
  unitsFromDecimal,
} from '@/privateLending/lenderTerms'
import { planSplit, type SplitOffer } from '@/privateLending/splitCoins'
import { getPrivateLendingWasm, type PrivateLendingWasm } from '@/privateLending/wasm'
import { AppProviders } from '@/providers/AppProviders'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { useTxProgress } from '@/providers/txProgress/useTxProgress'
import { delay } from '@/utils/async'
import { formatCollateralUnits, formatPrincipalUnits, truncateAddress } from '@/utils/format'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className='flex flex-col gap-4'>
      <h2 className='text-section font-semibold'>{title}</h2>
      <div className='flex flex-wrap items-center gap-3'>{children}</div>
    </section>
  )
}

// The key `keyText.test.ts` pins: the lending key of the master blinding key [1; 32].
const TEXT_1 = 'lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x'
// The lending key of the master blinding key [2; 32].
const TEXT_2 = 'lk1rhtk02ht3dmtx5agttchy6zc64eukd6w5ly4hk2zpf64v3wuc6dstmgz5e'
const LENDERS = [
  { name: 'Acme Capital', keyText: TEXT_1 },
  { name: 'Borealis Credit', keyText: TEXT_2 },
]

/**
 * The paste field against a directory lender: Acme Capital (TEXT_1) or Borealis Credit, switched
 * on one page as `/borrow/:lenderKey` switches them.
 */
function KeyCheckDemo({ wasm }: { wasm: PrivateLendingWasm }) {
  const [lenderIndex, setLenderIndex] = useState(0)
  const lender = LENDERS[lenderIndex]
  const expectedPubkey = wasm.decodeLendingKey(lender.keyText)
  const { input, dispatch, view } = useKeyCheck({
    expectedPubkey,
    ownPubkey: undefined,
    codec: wasm,
  })
  const [proposedTo, setProposedTo] = useState<string | null>(null)

  return (
    <div className='flex w-full max-w-xl flex-col gap-3'>
      <UiButton
        variant='tertiary'
        className='self-start'
        onPress={() => setLenderIndex(index => 1 - index)}
      >
        Switch lender
      </UiButton>
      <KeyCheck
        lenderName={lender.name}
        input={input}
        view={view}
        onInput={dispatch}
        onProposeToPasted={setProposedTo}
      />
      <p className='text-muted text-note' data-testid='send-to'>
        Send to: {view.sendTo ?? 'blocked'}
        {proposedTo && ` · would propose to ${proposedTo}`}
      </p>
    </div>
  )
}

const { principalAsset: PRINCIPAL, collateralAsset: COLLATERAL } = NETWORK_CONFIG

/** Acme's published terms, as the canvas's Proposals page shows them. */
const ACME_TERMS: PairTermsInput = {
  principal_asset: PRINCIPAL.id,
  collateral_asset: COLLATERAL.id,
  min_apr_bps: 600,
  max_principal_per_collateral: maxPrincipalPerCollateralFromDisplay(
    '62000',
    PRINCIPAL.decimals,
    COLLATERAL.decimals,
  ).toString(),
  min_term_days: 30,
  max_term_days: 180,
  min_principal: unitsFromDecimal('100', PRINCIPAL.decimals).toString(),
  max_principal: unitsFromDecimal('50000', PRINCIPAL.decimals).toString(),
}

const principalText = (coins: string) =>
  `${formatPrincipalUnits(unitsFromDecimal(coins, PRINCIPAL.decimals), PRINCIPAL.decimals)} ${PRINCIPAL.symbol}`
const collateralText = (coins: string) =>
  `${formatCollateralUnits(unitsFromDecimal(coins, COLLATERAL.decimals), COLLATERAL.decimals)} ${COLLATERAL.symbol}`

/** A txid no chain holds: the panel's status poll finds nothing, quietly. */
const FAKE_TXID = 'f00d'.repeat(16)

/**
 * A fake run, through the stepper about two seconds a step, that resolves to `FAKE_TXID`. Inside
 * the app's providers, which the stepper needs and this page is outside of.
 */
function useFakeExecute(): () => Promise<{ txid: string }> {
  const { startTxProgress } = useTxProgress()
  return async () => {
    const advance = startTxProgress(getStandardTransactionSteps(null))
    await advance('signing')
    await advance('finalizing')
    await advance('broadcasting')
    await delay(2000)
    return { txid: FAKE_TXID }
  }
}

/**
 * The in-page transaction panel on a fake run. "Done" starts it over, the link below checks that
 * leaving the page waits for the run, and the line under it what the wallet menu's Disconnect
 * does meanwhile (the menu itself needs a connected wallet).
 */
function TxPanelDemo() {
  const execute = useFakeExecute()
  const [round, setRound] = useState(0)
  const { txRunning } = useTxProgress()
  const { reason } = disconnectOffer({ txRunning })

  return (
    <div className='flex w-full max-w-md flex-col gap-3'>
      <div className='border-line rounded-3xl border p-6'>
        <PrivateTxPanel
          key={round}
          heading={<h3 className='text-section font-semibold'>Accept</h3>}
          label='Accept and lend'
          eyebrow='Accept and lend'
          summary={[
            { label: 'You lend', value: principalText('5000') },
            { label: 'Collateral', value: collateralText('0.12') },
          ]}
          execute={execute}
          onDone={() => setRound(count => count + 1)}
          notice={
            <p className='text-muted text-sm'>
              The app signs it with the seed phrase you connected.
            </p>
          }
        >
          <div className='grid grid-cols-2 gap-x-6 gap-y-4'>
            <Figure label='You lend' value={principalText('5000')} />
            <Figure label='Due by' value='block 2,843,862' />
          </div>
        </PrivateTxPanel>
      </div>
      <p className='text-muted text-sm'>
        While it runs,{' '}
        <Link className='underline' to='/dev/lend/proposals'>
          the lender&apos;s proposals
        </Link>{' '}
        wait.
      </p>
      <p className='text-muted text-sm'>
        The wallet menu&apos;s Disconnect: {reason ?? 'offered.'}
      </p>
    </div>
  )
}

/**
 * A transaction dialog on a fake run, as the loan book's Liquidate opens it: a bottom drawer
 * below 640 px, a centred modal from there, and the kind it opened as while it stays open. While
 * the run lasts, nothing dismisses it. The field keeps its own text, inside the dialog, so the
 * text survives only if the dialog is not remounted, such as by a resize.
 */
function DialogDemo() {
  const execute = useFakeExecute()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <UiButton variant='secondary' onPress={() => setIsOpen(true)}>
        Open a dialog
      </UiButton>
      <PrivateTxShell
        isOpen={isOpen}
        title='Liquidate'
        chip={<StatusPill tone='warning'>Overdue by 3 days</StatusPill>}
        label='Liquidate'
        variant='danger-soft'
        eyebrow='Liquidate'
        summary={[{ label: 'You take', value: collateralText('0.12') }]}
        execute={execute}
        onClose={() => setIsOpen(false)}
      >
        <DetailsPanel
          rows={[
            // A copyable txid and a key, one above the other, as the action dialogs show them.
            { label: 'Loan', value: truncateAddress(FAKE_TXID), copyValue: FAKE_TXID },
            { label: 'Borrower', value: <LendingKey keyText={TEXT_2} /> },
            { label: 'Collateral', value: collateralText('0.12') },
            { label: 'Principal', value: principalText('5000') },
            {
              label: 'Interest',
              value: principalText('80.14'),
              note: 'The repayment minus the principal.',
            },
            { label: 'Expiry block', value: '#2,843,862' },
            { label: 'Status', value: <OfferStatusChip status='active' /> },
          ]}
        />
        <UiTextField
          label='Note'
          description='A demo field: its text stays when the window is resized.'
        />
      </PrivateTxShell>
    </>
  )
}

/** Testnet's usual fee rate, sat/kvb. */
const SPLIT_FEE_RATE = 100

/** The split dialog's states on fixed coins: `?split=<state>` opens one as the page loads. */
const SPLIT_DEMOS = {
  ok: { label: 'Split coins', live: splitOf([200_000n]) },
  'no-coins': { label: 'No coins', live: splitOf([]) },
  'too-small': { label: 'Too small', live: splitOf([9_000n]) },
  unsent: { label: 'Saved, not sent', live: splitOf([200_000n]) },
} as const

type SplitDemoState = keyof typeof SPLIT_DEMOS

function splitOf(coins: bigint[]): SplitShownPlan {
  return { plan: planSplit(coins, value => value, SPLIT_FEE_RATE), coinsNow: coins.length }
}

function isSplitDemoState(value: string | null): value is SplitDemoState {
  return value !== null && value in SPLIT_DEMOS
}

/** A split saved but not broadcast, for `unsent`: "Broadcast again" finds no such record here. */
const UNSENT_SPLIT: PrivateTxRecord = {
  txid: FAKE_TXID,
  kind: 'private_split_coins',
  walletScriptPubkey: '',
  offerTxid: FAKE_TXID,
  txHex: '',
  broadcastStatus: 'built',
  confirmationStatus: 'processing',
  confirmations: null,
  createdAt: 0,
  updatedAt: 0,
  errorMessage: 'the network did not answer',
}

/** The menu's "Coins" with a split on offer, waiting for one, and held by an unsent proposal. */
const COINS_ROWS: { coins: number; offer: SplitOffer }[] = [
  { coins: 2, offer: { kind: 'new' } },
  { coins: 6, offer: { kind: 'wait', reason: 'split' } },
  { coins: 1, offer: { kind: 'wait', reason: 'proposal' } },
]

/**
 * The "Split coins" dialog on fixed coins and a fake run, in each of its states, and the wallet
 * menu's "Coins" (the menu itself needs a connected wallet), at the menu's widths.
 */
function SplitDemo() {
  const execute = useFakeExecute()
  const fmt = useAmountFormat()
  const [params] = useSearchParams()
  const initial = params.get('split')
  const [open, setOpen] = useState<{ state: SplitDemoState; round: number } | null>(
    isSplitDemoState(initial) ? { state: initial, round: 0 } : null,
  )

  return (
    <div className='flex w-full flex-col gap-4'>
      <div className='flex flex-wrap gap-3'>
        {(Object.keys(SPLIT_DEMOS) as SplitDemoState[]).map(state => (
          <UiButton
            key={state}
            variant='secondary'
            onPress={() => setOpen(current => ({ state, round: (current?.round ?? 0) + 1 }))}
          >
            {SPLIT_DEMOS[state].label}
          </UiButton>
        ))}
      </div>
      <div className='flex flex-wrap items-start gap-4'>
        {COINS_ROWS.map(({ coins, offer }) => (
          <div
            key={coins}
            className='bg-overlay shadow-panel max-w-[48svw] rounded-2xl p-4 md:min-w-55'
          >
            <WalletCoinsRow
              coins={coins}
              offer={offer}
              onSplit={() =>
                setOpen(current => ({ state: 'ok', round: (current?.round ?? 0) + 1 }))
              }
            />
          </div>
        ))}
      </div>
      {open !== null && (
        <SplitCoinsView
          key={open.round}
          isOpen
          onClose={() => setOpen(null)}
          live={SPLIT_DEMOS[open.state].live}
          unsentTx={open.state === 'unsent' ? UNSENT_SPLIT : undefined}
          execute={() => execute()}
          fmt={fmt}
        />
      )}
    </div>
  )
}

const VARIANTS = [
  { variant: 'primary', label: 'Primary' },
  { variant: 'secondary', label: 'Secondary' },
  { variant: 'tertiary', label: 'Quiet' },
  { variant: 'danger', label: 'Liquidate' },
  { variant: 'danger-soft', label: 'Soft warning' },
] as const

export default function ComponentsPage() {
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

  return (
    <main className='bg-surface text-foreground mx-auto flex min-h-screen max-w-5xl flex-col gap-10 px-6 py-10'>
      <div className='flex items-center justify-between gap-4'>
        <h1 className='text-title font-semibold'>Components</h1>
        <ThemeSwitch />
      </div>

      <Section title='Buttons'>
        {VARIANTS.map(({ variant, label }) => (
          <UiButton key={variant} variant={variant}>
            {label}
          </UiButton>
        ))}
      </Section>
      <Section title='Buttons, disabled'>
        {VARIANTS.map(({ variant, label }) => (
          <UiButton key={variant} variant={variant} isDisabled>
            {label}
          </UiButton>
        ))}
      </Section>
      <Section title='Buttons, pending, large and icon-only'>
        <UiButton variant='primary' isPending loadingText='Sending…'>
          Send
        </UiButton>
        <UiButton variant='primary' size='lg'>
          Large primary
        </UiButton>
        <UiButton variant='secondary' size='lg'>
          Large secondary
        </UiButton>
        <UiButton variant='tertiary' isIconOnly aria-label='Done'>
          <CheckIcon />
        </UiButton>
      </Section>

      <Section title='Privacy tags'>
        <PrivacyTag kind='private' />
        <PrivacyTag kind='public' />
        <PrivacyTag kind='private'>Private to you and the lender</PrivacyTag>
      </Section>

      <Section title='Status pills'>
        <StatusPill tone='good' icon={<CheckIcon />}>
          Verified
        </StatusPill>
        <StatusPill tone='neutral'>Waiting for the lender</StatusPill>
        <StatusPill tone='warning'>Due in 2 days</StatusPill>
      </Section>

      <Section title='Lending key'>
        <LendingKey keyText={TEXT_1} />
        <LendingKey keyText={TEXT_1} name='Acme Capital' />
        <LendingKey keyText={TEXT_1} name='Acme Capital' copy='labelled' />
        <LendingKey keyText={TEXT_1} form='full' copy='none' />
        <div className='surface-night rounded-2xl p-4'>
          <LendingKey keyText={TEXT_1} name='Acme Capital' form='full' />
        </div>
      </Section>

      <Section title='Key check'>{wasm ? <KeyCheckDemo wasm={wasm} /> : 'Loading…'}</Section>

      <Section title='Figures'>
        <div className='grid w-full max-w-xl grid-cols-2 gap-x-6 gap-y-4'>
          <Figure
            label='You borrow'
            value={principalText('5000')}
            note='Paid out when Acme accepts'
          />
          <Figure label='Collateral' value={collateralText('0.12')} />
          <Figure label='APR' value='6.5 %' />
          <Figure
            label='Term'
            value='90 days'
            note='Counted from the block your proposal confirms in'
          />
        </div>
        <div className='flex flex-wrap gap-10'>
          <Figure layout='stat' label='Lent out' value={principalText('125000')} />
          <Figure layout='stat' label='Active loans' value='14' />
        </div>
      </Section>

      <Section title='Terms bar'>
        <div className='w-full'>
          <TermsBar
            title='Your published terms'
            pair={ACME_TERMS}
            principal={PRINCIPAL}
            collateral={COLLATERAL}
            note='Published 2 days ago'
          />
        </div>
      </Section>

      <Section title='Outsider view'>
        <div className='w-full max-w-sm'>
          <OutsiderView
            rows={[
              // Spec 5.5: that a private loan was created, and when, is public; its terms are not.
              { label: 'A private loan created', value: 'Today, 14:02', hidden: false },
              { label: 'Collateral', value: collateralText('0.12'), hidden: true },
              { label: 'Borrowed', value: principalText('5000'), hidden: true },
              { label: 'APR', value: '6.5 %', hidden: true },
              { label: 'Term', value: '90 days', hidden: true },
            ]}
          />
        </div>
      </Section>

      {/* One set of the app's providers for both demos, which need them. */}
      <AppProviders>
        <div className='flex flex-col gap-10'>
          <Section title='Transaction panel'>
            <TxPanelDemo />
          </Section>
          <Section title='Dialog'>
            <DialogDemo />
          </Section>
          <Section title='Split coins'>
            <SplitDemo />
          </Section>
        </div>
      </AppProviders>

      <Section title='Logo in a header'>
        {/* The stamp rises above the logo's box, into a header's padding, as it does there. */}
        <div className='pt-4'>
          <HeaderLogo />
        </div>
      </Section>
      <Section title='Logo lockup'>
        {/* The full-size lockup is wider than a phone: it scrolls inside its box (spec 7), with
            room on the right for the stamp's shadow, which the box would otherwise clip. */}
        <div className='max-w-full overflow-x-auto pr-4'>
          <LogoLockup />
        </div>
        <LogoLockup size={56} />
      </Section>

      <Section title='Theme switch'>
        <ThemeSwitch />
      </Section>
    </main>
  )
}
