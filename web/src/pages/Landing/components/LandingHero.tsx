import { buttonVariants } from '@heroui/react'
import { Link } from 'react-router-dom'

import type { RoutePath } from '@/constants/routes'

import { EXAMPLE_LOAN, HERO, ROLES } from '../landingContent'
import { LoanViews } from './LoanViews'

/** The surface button: HeroUI's quiet button with the surface as its fill. */
const SURFACE_BUTTON = `${buttonVariants({ variant: 'tertiary' })} text-foreground [--button-bg:var(--surface)]`

const ENTRANCE =
  'min-h-13 rounded-full px-7 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus focus-visible:outline-solid'

/**
 * An entrance to one of the two areas, as the hero and If you borrow / If you lend draw it: both
 * the same height and padding (6.1, "side by side and equal"), Borrow in the primary colour and
 * the console on the surface. The surface is set through HeroUI's `--button-bg`, so the hover
 * still shows. The ring is drawn here (spec 7): `.button` removes the outline, and HeroUI's own
 * ring follows react-aria's `data-focus-visible`, which a plain link never gets.
 */
export function EntranceLink({
  label,
  to,
  primary,
}: {
  label: string
  to: RoutePath
  primary: boolean
}) {
  const variant = primary ? buttonVariants({ variant: 'primary' }) : SURFACE_BUTTON
  return (
    <Link to={to} className={`${variant} ${ENTRANCE}`}>
      {label}
    </Link>
  )
}

/**
 * The hero (6.1): the headline, the sub-line, the two entrances, and the two views of one loan
 * with its figures drawn large behind them. The section clips the figures sideways, so a phone
 * never scrolls sideways; `isolate` keeps them behind every view and every line of text.
 */
export function LandingHero() {
  return (
    <section className='relative isolate mx-auto max-w-[1200px] overflow-x-clip px-4 pt-16 pb-24 sm:px-8'>
      <div className='flex flex-col items-center gap-14'>
        <div className='flex max-w-[820px] flex-col items-center gap-6 text-center'>
          <h1 className='font-display text-title sm:text-hero font-bold text-balance'>
            {HERO.headline}
          </h1>
          <p className='text-ink-body max-w-[36em] text-lg sm:text-xl'>{HERO.subline}</p>
          <div className='flex flex-wrap justify-center gap-3 pt-2'>
            {ROLES.map(({ action }) => (
              <EntranceLink key={action.to} {...action} />
            ))}
          </div>
        </div>

        <div className='relative w-full'>
          <div
            aria-hidden='true'
            className='font-display text-hero-figure pointer-events-none absolute inset-x-0 -top-10 -z-10 flex flex-col items-center text-[88px] leading-[0.95] font-bold tracking-[-0.04em] whitespace-nowrap select-none sm:top-1/2 sm:-translate-y-1/2 sm:text-[168px]'
          >
            {EXAMPLE_LOAN.figures.map(figure => (
              <span key={figure}>{figure}</span>
            ))}
          </div>
          <LoanViews />
        </div>
      </div>
    </section>
  )
}
