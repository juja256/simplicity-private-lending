// Colour only through tokens (plan 2's global constraints): a class with a fixed colour, such as
// `bg-[#f3f1fc]`, reads in one theme only. Icons and artwork that keep their colour in both
// themes are the exceptions.
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC = path.resolve(import.meta.dirname, '..')
const FIXED_COLOUR_CLASS = /[a-z]+(?:-[a-z]+)*-\[#[0-9a-fA-F]{3,8}\]/g

/** Artwork: Jade's brand square behind its logo. */
const ALLOWED = new Set(['components/modals/ConnectWalletModal.tsx: bg-[#00B093]'])

describe('components', () => {
  it('take every colour from a token', () => {
    const files = fs
      .readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter(name => name.endsWith('.tsx') && !name.startsWith(path.join('components', 'icons')))
    expect(files.length).toBeGreaterThan(50)

    const found = files.flatMap(file =>
      [...fs.readFileSync(path.join(SRC, file), 'utf8').matchAll(FIXED_COLOUR_CLASS)]
        .map(([match]) => `${file}: ${match}`)
        .filter(entry => !ALLOWED.has(entry)),
    )
    expect(found).toEqual([])
  })
})
