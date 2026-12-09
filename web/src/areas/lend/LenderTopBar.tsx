import { Skeleton } from '@heroui/react'
import { type ReactNode, useId } from 'react'
import { Link, NavLink } from 'react-router-dom'

import { HeaderLogo } from '@/components/brand/LogoLockup'
import CopyButton from '@/components/CopyButton'
import LendingKey from '@/components/LendingKey'
import ThemeSwitch from '@/components/ThemeSwitch'
import { RoutePath } from '@/constants/routes'

import type { ConsoleTab } from './consoleTabs'

const FOCUS_RING =
  'focus-visible:outline-focus focus-visible:outline-2 focus-visible:outline-offset-2'

interface LenderTopBarProps {
  tabs: ConsoleTab[]
  /**
   * The connected lender: its directory name, from its verified entry only, and its lending key.
   * `'loading'` while the wallet's key is read; undefined without a wallet.
   */
  identity?: { name?: string; keyText: string } | 'loading'
  /** The wallet's balance and button (`WalletSummary`), or a fixture's. */
  wallet: ReactNode
}

/** The console's sections as pills; Proposals stays active on a proposal's own page. */
function ConsoleNav({ tabs }: { tabs: ConsoleTab[] }) {
  return (
    <nav aria-label='Lender console' className='max-sm:w-full'>
      <ul className='bg-background flex gap-1 rounded-full p-1'>
        {tabs.map(({ to, label, count }) => (
          <li key={to} className='flex max-sm:flex-1'>
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex min-h-11 flex-1 items-center justify-center rounded-full px-2 text-center text-sm leading-tight transition-colors motion-reduce:transition-none sm:px-4 ${FOCUS_RING} ${
                  isActive
                    ? 'bg-surface text-foreground font-semibold'
                    : 'text-muted hover:text-foreground'
                }`
              }
            >
              {/* One inline run, so the space before the count is part of the link's name. */}
              <span>
                {label}
                {count !== undefined && (
                  <>
                    {' '}
                    <span className='bg-private text-on-private ms-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 align-middle text-xs font-semibold tabular-nums'>
                      {count}
                      <span className='sr-only'> waiting</span>
                    </span>
                  </>
                )}
              </span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * The lender's name over its short key, with Copy key beside them. The name is directory text the
 * key's holder chose, so it is isolated and cut to one line, with an ellipsis and in full in its
 * title; from 1280 px it is what gives way when the bar is short of room, down to the key's width
 * (`min-w-min`: the name may break anywhere, so the key sets the column's least width), so that
 * the key never runs under Copy.
 */
function Identity({ name, keyText }: { name?: string; keyText: string }) {
  const nameId = useId()
  return (
    <div className='flex min-w-0 items-center gap-1 xl:min-w-min'>
      <div className='flex min-w-0 flex-col xl:min-w-min'>
        {name ? (
          <bdi
            id={nameId}
            className='line-clamp-1 max-w-48 text-sm font-semibold [overflow-wrap:anywhere]'
            title={name}
          >
            {name}
          </bdi>
        ) : null}
        <span className='text-muted text-xs'>
          <LendingKey keyText={keyText} form='short' copy='none' />
        </span>
      </div>
      <CopyButton
        value={keyText}
        aria-label='Copy key'
        aria-describedby={name ? nameId : undefined}
        className='shrink-0'
      />
    </div>
  )
}

/**
 * The lender console's top bar (spec 6.2): the logo and "Lender console", the console's tabs, and
 * on the right the lender's name and key, the wallet and the theme. From 1280 px it is one row,
 * the directory name narrowing to fit, down to its key's width; past that the right-hand side takes
 * a row of its own rather than run the key under Copy. Below 1280 px it wraps, and below 640 px the
 * tabs take a row of their own.
 */
export default function LenderTopBar({ tabs, identity, wallet }: LenderTopBarProps) {
  return (
    <header className='bg-surface text-foreground'>
      <div className='mx-auto flex w-full max-w-app flex-wrap items-center gap-4 px-4 py-3.5 sm:px-8'>
        <div className='flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3 xl:shrink-0'>
          <Link
            to={RoutePath.Landing}
            className={`flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-sm ${FOCUS_RING}`}
          >
            <HeaderLogo />
            <span className='font-display text-lg leading-tight font-bold'>Lender console</span>
          </Link>
          <ConsoleNav tabs={tabs} />
        </div>

        {/* On a phone the theme sits beside the key, and the wallet takes the next row. From
            1280 px this side doesn't wrap: only the name shrinks. It joins the logo's row at its
            least width (`basis-0` and `min-w-min`), then grows back to its full width
            (`max-w-max`), so the bar wraps only once the name is down to the key's width. */}
        <div className='flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 max-sm:w-full sm:ms-auto xl:max-w-max xl:min-w-min xl:grow xl:basis-0 xl:flex-nowrap'>
          {identity === 'loading' ? (
            <Skeleton className='h-9 w-40 rounded' />
          ) : identity ? (
            <Identity name={identity.name} keyText={identity.keyText} />
          ) : null}
          <div className='empty:hidden max-sm:order-2 max-sm:basis-full xl:shrink-0'>{wallet}</div>
          <div className='max-sm:order-1 max-sm:ms-auto xl:shrink-0'>
            <ThemeSwitch />
          </div>
        </div>
      </div>
    </header>
  )
}
