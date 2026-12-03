// The Frosted system's components in their variants, for checking a theme or a change by eye and
// with `scripts/screens.ts`. Registered only in development (App.tsx), so builds hold neither the
// page nor its path.
import { type ReactNode, useEffect, useState } from 'react'

import Logo from '@/components/brand/Logo'
import LogoLockup from '@/components/brand/LogoLockup'
import Figure from '@/components/Figure'
import CheckIcon from '@/components/icons/CheckIcon'
import KeyCheck from '@/components/KeyCheck'
import LendingKey from '@/components/LendingKey'
import OutsiderView from '@/components/OutsiderView'
import PrivacyTag from '@/components/PrivacyTag'
import StatusPill from '@/components/StatusPill'
import TermsBar from '@/components/TermsBar'
import ThemeSwitch from '@/components/ThemeSwitch'
import { UiButton } from '@/components/ui/UiButton'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { useKeyCheck } from '@/hooks/useKeyCheck'
import {
  maxPrincipalPerCollateralFromDisplay,
  type PairTermsInput,
  unitsFromDecimal,
} from '@/privateLending/lenderTerms'
import { getPrivateLendingWasm, type PrivateLendingWasm } from '@/privateLending/wasm'
import { formatAmount } from '@/utils/format'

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
  `${formatAmount(unitsFromDecimal(coins, PRINCIPAL.decimals), PRINCIPAL.decimals)} ${PRINCIPAL.symbol}`
const collateralText = (coins: string) =>
  `${formatAmount(unitsFromDecimal(coins, COLLATERAL.decimals), COLLATERAL.decimals)} ${COLLATERAL.symbol}`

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

      <Section title='Logo'>
        <Logo />
      </Section>
      <Section title='Logo lockup'>
        <LogoLockup />
        <LogoLockup size={56} />
      </Section>

      <Section title='Theme switch'>
        <ThemeSwitch />
      </Section>
    </main>
  )
}
