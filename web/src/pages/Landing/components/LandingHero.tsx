import { buttonVariants } from '@heroui/react'
import { Link } from 'react-router-dom'

import type { RoutePath } from '@/constants/routes'

import { HERO, ROLES } from '../landingContent'
import { LoanViews } from './LoanViews'

/** The surface button: HeroUI's quiet button with the surface as its fill. */
const SURFACE_BUTTON = `${buttonVariants({ variant: 'tertiary' })} text-foreground [--button-bg:var(--surface)]`

const ENTRANCE = 'min-h-13 rounded-full px-7 font-semibold'

/**
 * An entrance to one of the two areas, as the hero and If you borrow / If you lend draw it: both
 * the same height and padding (6.1, "side by side and equal"), Borrow in the primary colour and
 * the console on the surface. The surface is set through HeroUI's `--button-bg`, so the hover
 * still shows. Its focus ring is every link button's, in `components.css` (spec 7).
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
 * The hero (6.1): the headline, the sub-line, the two entrances, and the two views of one loan,
 * with its figures drawn large behind the outsider's frosted view (`LoanViews`).
 */
export function LandingHero() {
  return (
    <section className='mx-auto max-w-[1200px] px-4 pt-16 pb-24 sm:px-8'>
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

        <div className='w-full'>
          <LoanViews />
        </div>
      </div>
    </section>
  )
}
