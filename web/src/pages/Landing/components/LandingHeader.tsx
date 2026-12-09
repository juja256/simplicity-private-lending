import { buttonVariants, Drawer } from '@heroui/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { HeaderLogo } from '@/components/brand/LogoLockup'
import ArrowSquareOutIcon from '@/components/icons/ArrowSquareOutIcon'
import MenuIcon from '@/components/icons/MenuIcon'
import ThemeSwitch from '@/components/ThemeSwitch'
import { env } from '@/constants/env'
import { RoutePath } from '@/constants/routes'

import { ANCHORS, landingNetwork } from '../landingContent'

/**
 * The ring of a plain link (spec 7). HeroUI's ring follows react-aria's `data-focus-visible`,
 * which a plain link never gets, so it is drawn here.
 */
const LINK_FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus focus-visible:outline-solid'

/** An anchor to this page's sections stays in the tab; Docs, like every external link, opens a new one. */
function linkTarget(href: string) {
  return href.startsWith('#') ? {} : { target: '_blank', rel: 'noopener noreferrer' }
}

/**
 * The landing's header (6.1): the logo, the anchors, the network tag and the theme switch. It is
 * not sticky and does not shrink. Below 1024 px the anchors move into the menu Drawer; below
 * 640 px the tag goes too, so the logo, the switch and Menu share one row. The entrances are in
 * the hero and under If you borrow / If you lend, not here.
 */
export function LandingHeader() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const { tag } = landingNetwork(env.VITE_NETWORK)

  return (
    <header className='mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-5 sm:px-8'>
      <Link
        to={RoutePath.Landing}
        className={`inline-flex min-h-11 shrink-0 items-center rounded-sm ${LINK_FOCUS_RING}`}
      >
        <HeaderLogo />
      </Link>

      <div className='flex items-center gap-2 sm:gap-4 lg:gap-6'>
        <nav aria-label='On this page' className='hidden items-center gap-3 lg:flex'>
          {ANCHORS.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              {...linkTarget(href)}
              className={`hover:text-private-ink inline-flex min-h-11 items-center rounded-sm px-1.5 text-[15px] font-medium transition-colors motion-reduce:transition-none ${LINK_FOCUS_RING}`}
            >
              {label}
            </a>
          ))}
        </nav>

        <span className='bg-surface text-muted text-note hidden shrink-0 rounded-full px-3 py-[5px] sm:inline-flex'>
          {tag}
        </span>

        <ThemeSwitch />

        <Drawer.Root isOpen={isMenuOpen} onOpenChange={setIsMenuOpen}>
          <Drawer.Trigger
            aria-label='Menu'
            className={`${buttonVariants({ variant: 'ghost', isIconOnly: true })} min-h-11 min-w-11 lg:hidden`}
          >
            <span className='flex size-full items-center justify-center'>
              <MenuIcon className='size-5' />
            </span>
          </Drawer.Trigger>
          <Drawer.Backdrop className='z-modal' variant='opaque'>
            <Drawer.Content placement='bottom' className='z-modal'>
              <Drawer.Dialog className='overflow-hidden pb-[calc(1.5rem+env(safe-area-inset-bottom))]'>
                <Drawer.Handle />
                <Drawer.Heading className='sr-only'>Menu</Drawer.Heading>
                <Drawer.Body className='overflow-x-hidden'>
                  <nav
                    aria-label='On this page'
                    className='divide-border -mx-6 flex flex-col divide-y'
                  >
                    {ANCHORS.map(({ label, href }) => (
                      <a
                        key={label}
                        href={href}
                        {...linkTarget(href)}
                        onClick={() => setIsMenuOpen(false)}
                        className='hover:bg-default active:bg-default text-foreground focus-visible:outline-focus flex min-h-11 items-center justify-between px-6 py-4 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid motion-reduce:transition-none'
                      >
                        {label}
                        {!href.startsWith('#') && (
                          <ArrowSquareOutIcon className='text-muted size-4 shrink-0' />
                        )}
                      </a>
                    ))}
                  </nav>
                </Drawer.Body>
              </Drawer.Dialog>
            </Drawer.Content>
          </Drawer.Backdrop>
        </Drawer.Root>
      </div>
    </header>
  )
}
