// Screenshots of the running app at a phone and a desktop width in both themes, for checking a
// redesign (spec section 8). Start `pnpm dev`, then:
//
//   pnpm exec tsx scripts/screens.ts / /dev/components
//
// Writes `screens/<path>-<width>-<theme>.png` (git-ignored) and prints each page's console errors
// every control or link smaller than the 44 × 44 px target (spec section 7), and a page wider than
// the window, which scrolls sideways. A link inside a paragraph is left out: WCAG 2.5.8 exempts
// inline links. So is a visually hidden control, clipped to nothing for screen readers only, such
// as react-aria's "Dismiss" in a dialog: no pointer can reach it. SCREENS_BASE_URL changes the
// server, `http://localhost:5173` by default.
import fs from 'node:fs'
import path from 'node:path'

import { chromium } from '@playwright/test'

const BASE_URL = process.env.SCREENS_BASE_URL ?? 'http://localhost:5173'
const WIDTHS = [390, 1280]
const THEMES = ['light', 'dark'] as const
const OUT_DIR = path.resolve(import.meta.dirname, '../screens')
const CONTROLS =
  'button, [role=button], input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea, a[href]'
const MIN_TARGET = 44

const paths = process.argv.slice(2)
if (paths.length === 0) {
  console.error('Usage: tsx scripts/screens.ts <path>…')
  process.exit(1)
}

function slug(pagePath: string): string {
  return pagePath.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'root'
}

fs.mkdirSync(OUT_DIR, { recursive: true })
const browser = await chromium.launch()
try {
  for (const pagePath of paths) {
    for (const width of WIDTHS) {
      for (const theme of THEMES) {
        const page = await browser.newPage({ viewport: { width, height: 900 } })
        const errors: string[] = []
        page.on('console', message => {
          if (message.type() === 'error') errors.push(message.text())
        })
        page.on('pageerror', error => errors.push(error.message))
        await page.addInitScript(
          choice => localStorage.setItem('confidential-lending:theme', choice),
          theme,
        )
        await page.goto(new URL(pagePath, BASE_URL).href, { waitUntil: 'networkidle' })

        const file = path.join(OUT_DIR, `${slug(pagePath)}-${width}-${theme}.png`)
        await page.screenshot({ path: file, fullPage: true })

        const small = await page.$$eval(
          CONTROLS,
          (elements, min) =>
            elements.flatMap(element => {
              // An inline link, in a sentence, is exempt (WCAG 2.5.8).
              if (element.tagName === 'A' && element.closest('p') !== null) return []
              const box = element.getBoundingClientRect()
              const style = getComputedStyle(element)
              const visible = box.width > 0 && box.height > 0 && style.visibility !== 'hidden'
              if (!visible || (box.width >= min && box.height >= min)) return []
              // Visually hidden, as `sr-only` or react-aria's VisuallyHidden clip it, itself or
              // through an ancestor: for screen readers only, not a pointer target.
              for (let node: Element | null = element; node; node = node.parentElement) {
                const { clip, clipPath } = getComputedStyle(node)
                if (clipPath === 'inset(50%)' || clip === 'rect(0px, 0px, 0px, 0px)') return []
              }
              const name =
                element.getAttribute('aria-label') ?? element.textContent?.trim().slice(0, 40) ?? ''
              return [
                `${element.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}×${Math.round(box.height)}`,
              ]
            }),
          MIN_TARGET,
        )

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        )

        process.stdout.write(
          `${pagePath} ${width} ${theme}: ${path.relative(process.cwd(), file)}\n`,
        )
        for (const error of errors) process.stdout.write(`  console error: ${error}\n`)
        for (const target of small) process.stdout.write(`  small target: ${target}\n`)
        if (overflow > 0) process.stdout.write(`  overflow: ${overflow} px wider than the window\n`)
        await page.close()
      }
    }
  }
} finally {
  await browser.close()
}
