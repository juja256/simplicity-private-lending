import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { HeaderLogo } from '@/components/brand/LogoLockup'
import ThemeSwitch from '@/components/ThemeSwitch'
import { RoutePath } from '@/constants/routes'

import type { BorrowerTab } from './borrowerSteps'

const FOCUS_RING =
  'focus-visible:outline-focus focus-visible:outline-2 focus-visible:outline-offset-2'

interface BorrowerTopBarProps {
  tabs: BorrowerTab[]
  /** The phone bar's one link, to the other end of the flow (`phoneSwitch`). */
  switchLink: { label: string; to: string }
  /** From 1024 px: the wallet's balance and button, which names the signer (`WalletSummary`). */
  wallet: ReactNode
  /** Below 1024 px: the same, with the receive address on the button. */
  compactWallet: ReactNode
}

/** The logo and "Borrow", leading to the landing page. */
function HomeLink() {
  return (
    <Link
      to={RoutePath.Landing}
      className={`flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-sm ${FOCUS_RING}`}
    >
      <HeaderLogo />
      <span className='font-display text-lg leading-tight font-bold'>Borrow</span>
    </Link>
  )
}

/**
 * The steps as numbered pills. Choose a lender and My loans are links; Propose needs a lender, so
 * it is never one, and shows as current only on a proposal's page.
 */
function StepTabs({ tabs }: { tabs: BorrowerTab[] }) {
  return (
    <nav aria-label='Borrowing steps'>
      <ol className='bg-background flex gap-1 rounded-full p-1'>
        {tabs.map(({ label, to, current }, index) => {
          const pill = `flex min-h-11 items-center gap-2 rounded-full ps-2 pe-4 text-sm leading-tight ${
            current ? 'bg-surface text-foreground font-semibold' : 'text-muted'
          }`
          const content = (
            <>
              <span
                aria-hidden
                className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                  current ? 'bg-private text-on-private' : 'bg-surface text-muted'
                }`}
              >
                {index + 1}
              </span>
              {label}
            </>
          )
          return (
            <li key={label} className='flex'>
              {to === null ? (
                <span aria-current={current ? 'step' : undefined} className={pill}>
                  {content}
                </span>
              ) : (
                <Link
                  to={to}
                  aria-current={current ? 'step' : undefined}
                  className={`${pill} transition-colors motion-reduce:transition-none ${FOCUS_RING} ${
                    current ? '' : 'hover:text-foreground'
                  }`}
                >
                  {content}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * The borrower app's top bar (spec 6.3), one banner with two parts, each hidden at the other's
 * widths so it leaves the accessibility tree:
 * - from 1024 px, a white bar like the console's: the logo and "Borrow", the steps as tabs, and
 *   on the right the wallet and the theme;
 * - below it, a compact bar on the page's ground: the logo and "Borrow", `switchLink`, the wallet
 *   with its address and the theme. It wraps; below 640 px the link and the wallet take a row of
 *   their own.
 */
export default function BorrowerTopBar({
  tabs,
  switchLink,
  wallet,
  compactWallet,
}: BorrowerTopBarProps) {
  return (
    <header className='text-foreground lg:bg-surface'>
      <div className='mx-auto hidden w-full max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-3 px-8 py-3.5 lg:flex'>
        <div className='flex min-w-0 flex-wrap items-center gap-x-7 gap-y-3'>
          <HomeLink />
          <StepTabs tabs={tabs} />
        </div>
        <div className='ms-auto flex min-w-0 items-center gap-x-4'>
          <div className='empty:hidden'>{wallet}</div>
          <ThemeSwitch />
        </div>
      </div>

      <div className='mx-auto flex w-full max-w-[1200px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:px-8 lg:hidden'>
        <HomeLink />
        {/* The right-hand side, which wraps as one. Below 640 px its parts join the bar instead:
            the theme beside the logo, and the link and the wallet on the next row. */}
        <div className='flex min-w-0 items-center gap-3 max-sm:contents sm:ms-auto'>
          {/* The wallet drops under the link when its balances are too wide to sit beside it. */}
          <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 max-sm:order-last max-sm:basis-full'>
            <Link
              to={switchLink.to}
              className={`bg-surface text-foreground hover:text-private-ink inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-colors motion-reduce:transition-none ${FOCUS_RING}`}
            >
              {switchLink.label}
            </Link>
            <div className='flex-1 empty:hidden'>{compactWallet}</div>
          </div>
          <div className='max-sm:ms-auto'>
            <ThemeSwitch />
          </div>
        </div>
      </div>
    </header>
  )
}
