import { useMemo } from 'react'
import { Link, Outlet } from 'react-router-dom'

import { useBlockHeight } from '@/api/esplora/hooks'
import ArrowRightIcon from '@/components/icons/ArrowRightIcon'
import { JadeUnlockModal } from '@/components/JadeUnlockModal'
import { RoutePath } from '@/constants/routes'
import { useDirectory } from '@/privateLending/hooks/useDirectory'
import { usePrivateOffers } from '@/privateLending/hooks/usePrivateOffers'
import { isOpenedOffer } from '@/privateLending/offerView'
import { useWallet } from '@/providers/wallet/useWallet'

import { NetworkNote } from '../NetworkNote'
import WalletSummary from '../WalletSummary'
import { bookSummary } from './bookSummary'
import { consoleTabs } from './consoleTabs'
import { shownName } from './displayName'
import LenderTopBar from './LenderTopBar'

const FOCUS_RING =
  'focus-visible:outline-focus focus-visible:outline-2 focus-visible:outline-offset-2'

/**
 * The connected lender for the top bar: the name its verified entry signed (an entry that did
 * not verify shows the key alone) and its lending key; loading while a wallet that can lend reads
 * its key.
 */
function useBarIdentity() {
  const { isReady, privateCapable } = useWallet()
  const { identity, own } = useDirectory({ ownEntry: true })
  const name = own?.check?.status === 'verified' ? shownName(own.entry?.display_name) : undefined

  if (identity) return { name, keyText: identity.keyText }
  return isReady && privateCapable ? ('loading' as const) : undefined
}

/**
 * The proposals that wait, as Proposals' title counts them (`bookSummary(…).waiting`): undefined
 * until the scan answers.
 */
function useWaiting(): number | undefined {
  const offers = usePrivateOffers()
  const { data: tipHeight } = useBlockHeight()
  const opened = useMemo(() => offers.data?.lending.filter(isOpenedOffer), [offers.data])
  return opened === undefined ? undefined : bookSummary(opened, tipHeight).waiting
}

/**
 * The lender console: the top bar with the console's tabs, the work area under it on
 * `--background`, and a footer with the way to the borrower side and the network.
 */
export default function LenderLayout() {
  const identity = useBarIdentity()
  const waiting = useWaiting()

  return (
    <div className='bg-background text-foreground flex min-h-screen flex-col'>
      <LenderTopBar tabs={consoleTabs(waiting)} identity={identity} wallet={<WalletSummary />} />

      <main className='mx-auto w-full max-w-app px-4 py-7 sm:px-8 sm:py-9'>
        <Outlet />
      </main>

      <footer className='mx-auto mt-auto flex w-full max-w-app flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-6 sm:px-8'>
        <Link
          to={RoutePath.Borrow}
          className={`text-private-ink inline-flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium hover:underline ${FOCUS_RING}`}
        >
          Borrower side
          <ArrowRightIcon className='size-4' />
        </Link>
        <NetworkNote />
      </footer>
      <JadeUnlockModal />
    </div>
  )
}
