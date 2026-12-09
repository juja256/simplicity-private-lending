import { Link, Outlet, useLocation } from 'react-router-dom'

import ArrowRightIcon from '@/components/icons/ArrowRightIcon'
import { JadeUnlockModal } from '@/components/JadeUnlockModal'
import { RoutePath } from '@/constants/routes'

import { NetworkNote } from '../NetworkNote'
import WalletSummary from '../WalletSummary'
import { borrowerStep, borrowerTabs, phoneSwitch } from './borrowerSteps'
import BorrowerTopBar from './BorrowerTopBar'

const FOCUS_RING =
  'focus-visible:outline-focus focus-visible:outline-2 focus-visible:outline-offset-2'

/**
 * The borrower app: the top bar, with the steps as tabs from 1024 px and a compact bar below it,
 * the page under it on `--background`, at most the app's width (`max-w-app`), and a footer with
 * the way to the lender console and the network.
 */
export default function BorrowerLayout() {
  const step = borrowerStep(useLocation().pathname)

  return (
    <div className='bg-background text-foreground flex min-h-screen flex-col'>
      <BorrowerTopBar
        tabs={borrowerTabs(step)}
        switchLink={phoneSwitch(step)}
        wallet={<WalletSummary />}
        compactWallet={<WalletSummary showSigner={false} />}
      />

      <main className='mx-auto w-full max-w-app px-4 py-7 sm:px-8 sm:py-9'>
        <Outlet />
      </main>

      <footer className='mx-auto mt-auto flex w-full max-w-app flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-6 sm:px-8'>
        <Link
          to={RoutePath.Lend}
          className={`text-private-ink inline-flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium hover:underline ${FOCUS_RING}`}
        >
          Lender console
          <ArrowRightIcon className='size-4' />
        </Link>
        <NetworkNote />
      </footer>
      <JadeUnlockModal />
    </div>
  )
}
