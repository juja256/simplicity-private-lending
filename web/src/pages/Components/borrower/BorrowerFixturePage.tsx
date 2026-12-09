// The borrower app's screens on fixed data, for checking them by eye and with `scripts/screens.ts`
// without a wallet or an indexer. Registered only in development (App.tsx), outside the app's
// providers: a screen's view here takes its data as props. The page has the Balance unit setting
// alone (`AssetDenominationProvider`, stored in this browser), so the fixtures write and take
// collateral amounts in the unit the wallet menu chose. `?confirming` shows the balance's
// "Confirming", as while a transaction the wallet sent waits for its block.
import type { ComponentType } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'

import { type BorrowerStep, borrowerTabs, phoneSwitch } from '@/areas/borrow/borrowerSteps'
import BorrowerTitle from '@/areas/borrow/BorrowerTitle'
import BorrowerTopBar from '@/areas/borrow/BorrowerTopBar'
import { WalletFigures } from '@/areas/WalletSummary'
import { UiButton } from '@/components/ui/UiButton'
import { AssetDenominationProvider } from '@/providers/assetDenomination/AssetDenominationProvider'

import { useFixtureFormat } from '../lender/fixtures'
import { type BorrowerScreen, FIXTURE_PATHS, FIXTURE_WALLET, isBorrowerScreen } from './fixtures'
import LendersFixture from './LendersFixture'
import LoansFixture from './LoansFixture'
import { ProposeFixture, ProposeKeyFixture } from './ProposeFixture'
import RepayFixture from './RepayFixture'

/** Each screen's view on the fixtures; a screen not listed shows a placeholder. */
const SCREEN_VIEWS: Partial<Record<BorrowerScreen, ComponentType>> = {
  lenders: LendersFixture,
  propose: ProposeFixture,
  'propose-key': ProposeKeyFixture,
  loans: LoansFixture,
  repay: RepayFixture,
}

/** The step of each screen, as `borrowerStep` puts its route: Repay is a page of My loans. */
const SCREEN_STEP: Record<BorrowerScreen, BorrowerStep> = {
  lenders: 0,
  propose: 1,
  'propose-key': 1,
  loans: 2,
  repay: 2,
}

/** The wallet slot on the fixture's figures, with `button` as the wallet button's text. */
function FixtureWallet({ button }: { button: string }) {
  const fmt = useFixtureFormat()
  const [params] = useSearchParams()
  return (
    <WalletFigures
      principal={FIXTURE_WALLET.principal}
      collateral={fmt.collateral(FIXTURE_WALLET.collateral)}
      confirming={params.has('confirming')}
    >
      <UiButton variant='secondary'>{button}</UiButton>
    </WalletFigures>
  )
}

export default function BorrowerFixturePage() {
  return (
    <AssetDenominationProvider>
      <BorrowerFixtures />
    </AssetDenominationProvider>
  )
}

function BorrowerFixtures() {
  const param = useParams().screen
  const screen = isBorrowerScreen(param) ? param : undefined
  const View = screen && SCREEN_VIEWS[screen]
  const step = screen ? SCREEN_STEP[screen] : 0

  return (
    <div className='bg-background text-foreground min-h-screen'>
      <BorrowerTopBar
        tabs={borrowerTabs(step, FIXTURE_PATHS)}
        switchLink={phoneSwitch(step, FIXTURE_PATHS)}
        wallet={<FixtureWallet button={FIXTURE_WALLET.signer} />}
        compactWallet={<FixtureWallet button={FIXTURE_WALLET.address} />}
      />
      <main className='mx-auto w-full max-w-app px-4 py-7 sm:px-8 sm:py-9'>
        {View ? (
          <View />
        ) : (
          <div className='flex flex-col gap-7'>
            <BorrowerTitle step={step}>{screen ?? 'Unknown screen'}</BorrowerTitle>
            <p className='bg-surface text-muted rounded-3xl px-6 py-12 text-center'>
              No fixture for this screen yet
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
