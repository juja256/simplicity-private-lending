// The page's name, its icons and its social image (spec 5.7 and 6.1), and no font from Google
// anywhere (spec 2, anti-goals).
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const WEB = path.resolve(import.meta.dirname, '../..')
const read = (file: string) => fs.readFileSync(path.join(WEB, file))
const html = read('index.html').toString('utf8')

/** The width and height in a PNG's IHDR chunk. */
function pngSize(file: string): [number, number] {
  const png = read(file)
  expect([...png.subarray(1, 4)].map(c => String.fromCharCode(c)).join('')).toBe('PNG')
  return [png.readUInt32BE(16), png.readUInt32BE(20)]
}

function meta(property: string): string | undefined {
  const tag = new RegExp(`<meta\\s+property="${property}"\\s+content="([^"]*)"`).exec(html)
  return tag?.[1]
}

function filesUnder(dir: string, pattern: RegExp): string[] {
  return fs
    .readdirSync(path.join(WEB, dir), { recursive: true, encoding: 'utf8' })
    .flatMap(name => {
      const file = path.join(dir, name)
      return pattern.test(name) && !file.startsWith(path.join('src', 'wasm')) ? [file] : []
    })
}

describe('the page', () => {
  it('is called Confidential Lending', () => {
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe('Confidential Lending')
    expect(meta('og:title')).toBe('Confidential Lending')
  })

  it('shares the logo lockup, 1800 × 945', () => {
    expect(meta('og:image')).toBe('%PUBLIC_URL%/og-image.png?v=3')
    const [width, height] = pngSize('public/og-image.png')
    expect([width, height]).toEqual([1800, 945])
    expect(meta('og:image:width')).toBe(String(width))
    expect(meta('og:image:height')).toBe(String(height))
  })

  it('links the ICO for old browsers and the SVG for the rest', () => {
    expect(html).toMatch(/<link rel="icon" href="\/favicon\.ico" sizes="32x32" \/>/)
    expect(html).toMatch(/<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml" \/>/)
  })
})

describe('the icons', () => {
  it('has a 512 px app icon', () => {
    expect(pngSize('public/icon-512.png')).toEqual([512, 512])
  })

  it('has a favicon.ico of 16 and 32 px', () => {
    const ico = read('public/favicon.ico')
    expect(ico.readUInt16LE(2)).toBe(1)
    const count = ico.readUInt16LE(4)
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + 16 * i])
    expect(sizes.sort((a, b) => a - b)).toEqual([16, 32])
  })

  it('draws the SVG icons with paths only, so they need no font and no page', () => {
    for (const file of ['public/favicon.svg', 'public/icon.svg']) {
      const svg = read(file).toString('utf8')
      expect(svg, file).toMatch(/^<svg /)
      expect(svg, file).not.toMatch(/<text|font-family|var\(/)
    }
  })
})

describe('fonts', () => {
  it('are never fetched from Google', () => {
    const files = ['index.html', ...filesUnder('src', /\.(css|ts|tsx|html)$/)]
    expect(files.length).toBeGreaterThan(100)
    for (const file of files) {
      expect(read(file).toString('utf8'), file).not.toMatch(/fonts\.(googleapis|gstatic)\.com/)
    }
  })
})
