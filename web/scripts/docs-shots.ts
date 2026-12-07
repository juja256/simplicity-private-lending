// The user guide's screenshots (`docs/docs/private-loans/guide.md`), taken from the landing page and
// the dev fixtures, which need no wallet or indexer. Start `pnpm dev`, then:
//
//   pnpm docs:shots
//
// Writes `docs/static/img/guide/<file>.png`: each screen at 1280 × 900 in the light theme, the
// window only. The fixtures show made-up lenders and loans; to take the screens from the real app,
// point SCREENS_BASE_URL at it and change the paths. SCREENS_BASE_URL changes the server,
// `http://localhost:5173` by default, as for `scripts/screens.ts`.
import fs from 'node:fs'
import path from 'node:path'

import { chromium } from '@playwright/test'

const BASE_URL = process.env.SCREENS_BASE_URL ?? 'http://localhost:5173'
const VIEWPORT = { width: 1280, height: 900 }
const THEME = 'light'
const OUT_DIR = path.resolve(import.meta.dirname, '../../docs/static/img/guide')

/** Each screen the guide shows, and the file it is saved as. */
const SHOTS = [
  { path: '/', file: 'landing' },
  { path: '/dev/borrow/lenders', file: 'choose-a-lender' },
  { path: '/dev/borrow/propose', file: 'propose' },
  { path: '/dev/borrow/loans', file: 'my-loans' },
  { path: '/dev/borrow/repay', file: 'repay' },
  { path: '/dev/lend/proposals', file: 'proposals' },
  { path: '/dev/lend/review', file: 'review' },
  { path: '/dev/lend/loans', file: 'loan-book' },
  { path: '/dev/lend/profile', file: 'profile' },
]

fs.mkdirSync(OUT_DIR, { recursive: true })
const browser = await chromium.launch()
try {
  for (const shot of SHOTS) {
    const page = await browser.newPage({ viewport: VIEWPORT })
    const errors: string[] = []
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(
      choice => localStorage.setItem('confidential-lending:theme', choice),
      THEME,
    )
    await page.goto(new URL(shot.path, BASE_URL).href, { waitUntil: 'networkidle' })

    const file = path.join(OUT_DIR, `${shot.file}.png`)
    await page.screenshot({ path: file, fullPage: false })
    process.stdout.write(`${shot.path}: ${path.relative(process.cwd(), file)}\n`)
    for (const error of errors) process.stdout.write(`  console error: ${error}\n`)
    await page.close()
  }
} finally {
  await browser.close()
}
