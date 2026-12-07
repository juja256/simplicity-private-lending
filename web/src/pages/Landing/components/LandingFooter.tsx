import { env } from '@/constants/env'
import { ExternalLink } from '@/constants/links'

import { landingNetwork } from '../landingContent'

/** The ring of a plain link (spec 7), which HeroUI's `data-focus-visible` ring never reaches. */
const LINK_FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus focus-visible:outline-solid'

/**
 * The landing's footer (6.1): what the app runs on and is built with, then the docs, the source
 * and, only where there is a faucet (Liquid testnet), the test assets. Each opens in a new tab.
 */
export function LandingFooter() {
  const { footer, testAssets } = landingNetwork(env.VITE_NETWORK)
  const links = [
    { label: 'Docs', href: ExternalLink.Docs },
    { label: 'Source', href: ExternalLink.GitHub },
    ...(testAssets ? [{ label: 'Get test assets', href: ExternalLink.Faucet }] : []),
  ]

  return (
    <footer className='text-muted mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 pt-7 pb-10 text-sm sm:px-8'>
      <p>{footer}</p>
      <div className='-mx-2 flex flex-wrap gap-x-2'>
        {links.map(({ label, href }) => (
          <a
            key={label}
            href={href}
            target='_blank'
            rel='noopener noreferrer'
            className={`hover:text-foreground inline-flex min-h-11 items-center rounded-sm px-2 transition-colors motion-reduce:transition-none ${LINK_FOCUS_RING}`}
          >
            {label}
          </a>
        ))}
      </div>
    </footer>
  )
}
