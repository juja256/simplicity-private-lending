// The Frosted tokens (spec section 5.1): both themes declare the palette, the dark block leaves no
// light colour behind, HeroUI's own dark theme never shows through, and the pairs the app draws
// keep their contrast.
import fs from 'node:fs'

import { describe, expect, it } from 'vitest'

const TOKENS = fs.readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
const HEROUI = fs.readFileSync(
  fs.realpathSync('node_modules/@heroui/react') + '/../styles/dist/themes/default/variables.css',
  'utf8',
)

interface Rule {
  selector: string
  decls: Record<string, string>
}

/** The innermost rules of `css`, with comments stripped: their selector and `--name: value` pairs. */
function rules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    decls: Object.fromEntries(
      [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
        name,
        value.trim(),
      ]),
    ),
  }))
}

function rule(css: string, test: (selector: string) => boolean): Record<string, string> {
  const found = rules(css).find(({ selector }) => test(selector))
  if (found === undefined) throw new Error('No such rule')
  return found.decls
}

const ours = {
  light: () => rule(TOKENS, selector => selector === ':root'),
  dark: () => rule(TOKENS, selector => /^:root\[data-theme=['"]dark['"]\]$/.test(selector)),
}

const normalize = (value: string) => value.replace(/\s+/g, '').toLowerCase()

const COLOUR_LITERAL = /#[0-9a-f]{3,8}\b|rgba?\(|oklch\(/i

const PALETTE: Record<string, [light: string, dark: string]> = {
  ground: ['#E6EDF3', '#0F1C2A'],
  surface: ['#FFFFFF', '#172A3D'],
  'surface-quiet': ['#F3F6F9', '#1E3349'],
  night: ['#0F2233', '#12244A'],
  'on-night': ['#FFFFFF', '#E8EFF6'],
  'on-night-muted': ['#C9D6E2', '#AFC0D1'],
  'on-night-accent': ['#A9C2FF', '#A9C2FF'],
  foreground: ['#0F2233', '#E8EFF6'],
  'ink-body': ['#2C3F50', '#C3D1DE'],
  muted: ['#475A6B', '#93A6BA'],
  line: ['#C5D2DD', '#2C445E'],
  divider: ['#E6EDF3', '#22384F'],
  private: ['#2450D6', '#2450D6'],
  'on-private': ['#FFFFFF', '#FFFFFF'],
  'private-ink': ['#2450D6', '#8FB0FF'],
  'private-tint': ['#E3EAFB', '#1C2F5C'],
  'private-text': ['#1B3FA8', '#A9C2FF'],
  public: ['#F6E7C8', '#3A2E14'],
  'public-text': ['#6E4700', '#F3D48A'],
  'warning-tint': ['#FDE6CF', '#3D2210'],
  'warning-text': ['#8A3B00', '#FFB27A'],
  'warning-strong': ['#6B2E00', '#FFD2B0'],
  glass: ['rgba(255,255,255,0.55)', 'rgba(23,42,61,0.55)'],
  'stamp-glass': ['rgba(255,255,255,0.45)', 'rgba(23,42,61,0.45)'],
  wordmark: ['#0F2233', '#EEF3F8'],
  tagline: ['#0F2233', '#C3D1DE'],
  'panel-shadow': ['0 30px 60px -44px rgba(15,34,51,0.5)', '0 30px 60px -44px rgba(0,0,0,0.7)'],
  'overlay-shadow': ['0 12px 32px -12px rgba(15,34,51,0.25)', '0 12px 32px -12px rgba(0,0,0,0.6)'],
  backdrop: ['rgba(15,34,51,0.4)', 'rgba(5,10,16,0.6)'],
}

/** WCAG 2 contrast ratio of two `#RRGGBB` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
  }
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

const TEXT_PAIRS = [
  ['foreground', 'ground'],
  ['foreground', 'surface'],
  ['foreground', 'surface-quiet'],
  ['ink-body', 'surface'],
  ['muted', 'ground'],
  ['muted', 'surface'],
  ['muted', 'surface-quiet'],
  ['private-ink', 'ground'],
  ['private-ink', 'surface'],
  ['private-text', 'private-tint'],
  ['public-text', 'public'],
  ['warning-text', 'warning-tint'],
  ['warning-strong', 'warning-tint'],
  ['warning-text', 'surface'],
  ['on-night', 'night'],
  ['on-night-muted', 'night'],
  ['on-night-accent', 'night'],
  ['on-private', 'private'],
  ['ink-body', 'line'],
]

const RING_PAIRS = [
  ['private-ink', 'ground'],
  ['private-ink', 'surface'],
  ['on-night-accent', 'night'],
  ['private-ink', 'warning-tint'],
]

describe('tokens.css', () => {
  it("declares the spec's palette in both themes", () => {
    const light = ours.light()
    const dark = ours.dark()
    for (const [name, [lightValue, darkValue]] of Object.entries(PALETTE)) {
      expect(normalize(light[`--${name}`] ?? ''), `light --${name}`).toBe(normalize(lightValue))
      expect(normalize(dark[`--${name}`] ?? ''), `dark --${name}`).toBe(normalize(darkValue))
    }
  })

  it('redeclares in the dark block every :root value that holds a colour literal and no var()', () => {
    const dark = ours.dark()
    const literal = Object.entries(ours.light()).filter(
      ([, value]) => COLOUR_LITERAL.test(value) && !value.includes('var('),
    )
    expect(literal.length).toBeGreaterThan(0)
    for (const [name] of literal) expect(dark, name).toHaveProperty(name)
  })

  it("gives a theme-following value to every variable HeroUI's dark theme changes", () => {
    const heroLight = rule(HEROUI, selector => selector.includes('[data-theme="light"]'))
    const heroDark = rule(
      HEROUI,
      selector => selector.includes('[data-theme="dark"]') && !selector.includes('vibrant'),
    )
    const changed = Object.keys(heroDark).filter(name => heroLight[name] !== heroDark[name])
    expect(changed.length).toBeGreaterThanOrEqual(31)
    const light = ours.light()
    const dark = ours.dark()
    for (const name of changed) {
      // Declared in our :root, it outranks HeroUI's dark block; it must then follow our theme:
      // redeclared for dark, built from our variables, or holding no colour at all (`none`).
      const value = light[name]
      const follows =
        name in dark ||
        (value !== undefined && (value.includes('var(--') || !COLOUR_LITERAL.test(value)))
      expect(follows, name).toBe(true)
    }
  })

  it('keeps text at 4.5:1 and focus rings at 3:1 in both themes', () => {
    for (const block of [ours.light(), ours.dark()]) {
      const color = (name: string) => block[`--${name}`] ?? ours.light()[`--${name}`]
      for (const [text, background] of TEXT_PAIRS) {
        const ratio = contrast(color(text), color(background))
        expect(ratio, `${text} on ${background}`).toBeGreaterThanOrEqual(4.5)
      }
      for (const [ring, background] of RING_PAIRS) {
        const ratio = contrast(color(ring), color(background))
        expect(ratio, `${ring} ring on ${background}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
})
