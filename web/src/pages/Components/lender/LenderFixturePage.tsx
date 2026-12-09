// The lender console's screens on fixed data, for checking them by eye and with
// `scripts/screens.ts` without a wallet or an indexer. Registered only in development (App.tsx),
// outside the app's providers: a screen's view here takes its data as props. The page has the
// Balance unit setting alone (`AssetDenominationProvider`, stored in this browser), so the
// fixtures write collateral amounts in the unit the wallet menu chose. `?confirming` shows the
// balance's "Confirming", as while a transaction the wallet sent waits for its block.
import type { ComponentType } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'

import { consoleTabs } from '@/areas/lend/consoleTabs'
import LenderTopBar from '@/areas/lend/LenderTopBar'
import { WalletFigures } from '@/areas/WalletSummary'
import { UiButton } from '@/components/ui/UiButton'
import { RoutePath } from '@/constants/routes'
import { AssetDenominationProvider } from '@/providers/assetDenomination/AssetDenominationProvider'

import {
  FIXTURE_LENDER,
  FIXTURE_WAITING,
  FIXTURE_WALLET,
  isLenderScreen,
  type LenderScreen,
  useFixtureFormat,
} from './fixtures'
import LoansFixture from './LoansFixture'
import ProfileFixture from './ProfileFixture'
import ProposalsFixture from './ProposalsFixture'
import ReviewFixture from './ReviewFixture'

/** Each screen's view on the fixtures; a screen not listed shows a placeholder. */
const SCREEN_VIEWS: Partial<Record<LenderScreen, ComponentType>> = {
  proposals: ProposalsFixture,
  review: ReviewFixture,
  loans: LoansFixture,
  profile: ProfileFixture,
}

/**
 * The fixture behind each tab, so the tab of the screen shown is active. Review is a proposal's
 * own page, under Proposals, as `/lend/proposals/:offerTxid` is in the console.
 */
function fixtureScreenOf(to: RoutePath, screen: LenderScreen | undefined): LenderScreen {
  if (to === RoutePath.LendLoans) return 'loans'
  if (to === RoutePath.LendProfile) return 'profile'
  return screen === 'review' ? 'review' : 'proposals'
}

export default function LenderFixturePage() {
  return (
    <AssetDenominationProvider>
      <LenderFixtures />
    </AssetDenominationProvider>
  )
}

function LenderFixtures() {
  const fmt = useFixtureFormat()
  const param = useParams().screen
  const [params] = useSearchParams()
  const screen = isLenderScreen(param) ? param : undefined
  const View = screen && SCREEN_VIEWS[screen]
  // Dev paths in place of the console's, which only these fixtures use.
  const tabs = consoleTabs(FIXTURE_WAITING).map(tab => ({
    ...tab,
    to: `/dev/lend/${fixtureScreenOf(tab.to, screen)}` as RoutePath,
  }))

  return (
    <div className='bg-background text-foreground min-h-screen'>
      <LenderTopBar
        tabs={tabs}
        identity={FIXTURE_LENDER}
        wallet={
          <WalletFigures
            principal={FIXTURE_WALLET.principal}
            collateral={fmt.collateral(FIXTURE_WALLET.collateral)}
            confirming={params.has('confirming')}
          >
            <UiButton variant='secondary'>{FIXTURE_WALLET.signer}</UiButton>
          </WalletFigures>
        }
      />
      <main className='mx-auto w-full max-w-app px-4 py-7 sm:px-8 sm:py-9'>
        {View ? (
          <View />
        ) : (
          <p className='bg-surface text-muted rounded-3xl px-6 py-12 text-center'>
            No fixture for this screen yet
          </p>
        )}
      </main>
    </div>
  )
}
