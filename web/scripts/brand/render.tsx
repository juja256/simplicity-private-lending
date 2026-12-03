// Draws the icons and the social image into public/ (spec 5.7). Run from web/ after changing the
// logo or the outlines:
//
//   pnpm exec tsx --tsconfig tsconfig.app.json scripts/brand/render.tsx
//
// favicon.svg and icon.svg are written as they are; the PNGs come from Chromium, so they match
// what a browser draws from the same SVG and markup.
//
// The pragma: tsx gives the app's automatic JSX runtime only to the files tsconfig.app.json includes.
/** @jsxRuntime automatic @jsxImportSource react */
import fs from 'node:fs'
import path from 'node:path'

import { chromium, type Page } from '@playwright/test'
import { renderToStaticMarkup } from 'react-dom/server'

import LogoLockup from '../../src/components/brand/LogoLockup'
import { appIcon } from './appIcon'
import { encodeIco } from './ico'

const WEB = path.resolve(import.meta.dirname, '../..')
const PUBLIC = path.join(WEB, 'public')
const OG_WIDTH = 1800
const OG_HEIGHT = 945

const write = (name: string, data: string | Uint8Array) => {
  fs.writeFileSync(path.join(PUBLIC, name), data)
  process.stdout.write(`wrote public/${name}\n`)
}

async function shoot(page: Page, html: string, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await page.setContent(html, { waitUntil: 'load' })
  return new Uint8Array(await page.screenshot({ omitBackground: true }))
}

const iconPage = (svg: string) =>
  `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`

/** The light lockup on the ground colour, centred, with the page's own tokens. */
function ogPage(): string {
  const tokens = fs.readFileSync(path.join(WEB, 'src/styles/tokens.css'), 'utf8')
  const lockup = renderToStaticMarkup(<LogoLockup size={200} />)
  return `<!doctype html><html data-theme="light"><head><style>${tokens}
html,body{margin:0}
body{width:${OG_WIDTH}px;height:${OG_HEIGHT}px;display:grid;place-items:center;background:var(--ground)}
</style></head><body>${lockup}</body></html>`
}

write('favicon.svg', appIcon(16))
write('icon.svg', appIcon(512))

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  const png16 = await shoot(page, iconPage(appIcon(16)), 16, 16)
  const png32 = await shoot(page, iconPage(appIcon(32)), 32, 32)
  write(
    'favicon.ico',
    encodeIco([
      { size: 16, png: png16 },
      { size: 32, png: png32 },
    ]),
  )
  write('icon-512.png', await shoot(page, iconPage(appIcon(512)), 512, 512))
  write('og-image.png', await shoot(page, ogPage(), OG_WIDTH, OG_HEIGHT))
} finally {
  await browser.close()
}
