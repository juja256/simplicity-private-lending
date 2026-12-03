# The Frosted system: implementation plan (plan 2 of 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the app the Frosted visual system: tokens for a light and a dark theme with a System / Light / Dark switch, the bundled fonts, the frosted-stamp logo and its icons, and the shared components of spec section 5.2. The screens themselves are plans 3 to 5.

**Architecture:**
- **Tokens.** One file of CSS variables, `tokens.css`, holds a light `:root` block and a `:root[data-theme='dark']` block of the same palette names. HeroUI's variables are derived from them once, so components never branch on the theme.
- **Theme.** A small controller, tested in Node with fakes, keeps `data-theme` on `<html>`. An inline script in `index.html` sets it before the first paint, under the same rules.
- **Logo.** The logo's letters are outlined to SVG paths once, with fontTools, from the bundled fonts. A render script draws the favicon, the app icon and the social image from those paths with Playwright's Chromium.
- **Components.** The shared components live in `src/components/`. Each has its rules in a pure function with a test where it has rules, and a dev-only page shows them all.

**Tech stack:** React 19, HeroUI v3, Tailwind v4 (`@theme`), vitest, `@fontsource-variable/*`, Python 3 with fontTools (outlines only), Playwright Chromium (rendering and screenshots).

**Spec:** `docs/superpowers/specs/2026-12-02-confidential-lending-redesign-design.md`:
- section 5.1 (all of it), 5.2, and 5.4's paste field;
- 5.6's "Copy key", 5.7, and 6.1's title, meta, favicon and social image;
- sections 7 and 8.

Plan 1 (`lk1` keys) is done on this branch.

## Global Constraints

**Colour**
- **Colour comes from tokens.** Components use the token utilities (`bg-surface`, `text-private-ink`, `surface-night`, …) or `var(--…)`. They never use a hex literal and never a `dark:` variant.
  - HeroUI's `dark:` variant falls back to `prefers-color-scheme`, so it would fire under a Light choice on a dark OS.
  - The exceptions are asset artwork in `src/components/icons/` and the app icon in `scripts/brand/`. They keep literal colours, because an icon does not follow the theme.
- **Hex values** are the spec's (section 5.1) or this plan's token table (Task 1), letter for letter.

**Type**
- **Fonts are bundled, never fetched.** Family names appear only in `theme.css`, through `--font-sans`, `--font-display` and `--font-mono`.
- Fontsource registers the `… Variable` names, so a bare `'Bricolage Grotesque'` silently falls back.
- No `fonts.googleapis.com` or `fonts.gstatic.com` may appear in `index.html`, `src/` or `dist/`.

**Spec and canvas**
- **The spec beats the canvas.** Where they differ, the spec wins:
  - the copy button reads "Copy key" (5.6), not "Copy the full key";
  - every target is at least 44 px (7), never the canvas's 32 px.
- **Copy** is in sentence case with plain verbs, and claims only what section 5.5 allows.

**Accessibility**
- Every focusable element shows a focus ring in `--focus` (the private colour, `#8FB0FF` in dark).
- Text is at least 4.5:1 against its background, and focus rings at least 3:1.

**Selectors**
- The lender nav keeps `aria-label='Lender console'`, because `scripts/demo/demo.spec.ts:227` finds it by that name.
- Any label this plan renames is renamed in `scripts/demo/demo.spec.ts` and `scripts/e2e-private-lending.ts` too.

**Where it runs**
- Claude Code on the owner's machine, in the repository, on branch `v2/redesign`, from `web/`:
  - `pnpm exec vitest run <file>` (all tests: `pnpm test`);
  - `pnpm exec tsc -b`;
  - `pnpm exec eslint <files>` and `pnpm exec prettier --write <files>`;
  - `pnpm build`.
- Task 3 also needs `python3` with fontTools and brotli (`python3 -c "import fontTools, brotli"`).
- Playwright's Chromium is already installed for the demo.
- The dev server is `pnpm dev` on `http://localhost:5173`. It needs neither Docker nor the stack for `/` and `/dev/components`. Without the stack, `/lend` and `/borrow` log failed requests to it.

**Commits**
- One per task on `v2/redesign`, with messages `web: …`.
- Never commit `Bob.seed`, `crates/contracts/tests/lending_security_audit.rs` or `docs/security/2026-11-02-public-lending-expired-offer.md`.
- Never push.

**Review**
- Task 5 is flagged important: it decides who receives a proposal. It gets its own review before Task 6.
- The other tasks are reviewed once, at the end.

**The final test is not part of this plan's run.** The owner does it afterwards in the design session (the desktop app's browser): every page at 390 and 1280 px in both themes.

## Review Focus

1. **Storage that throws, or holds a value this build does not know** (a private window, blocked storage, an old value). The app follows the system and never throws, before the first paint and after. Tested in Task 2.
2. **Light chosen on a dark OS, or Dark on a light one.** The choice holds across a reload with no flash of the other theme, and no HeroUI dark colour shows through under Light. Tested in Tasks 1 (HeroUI coverage) and 2 (the pre-paint script against the module).
3. **The OS switches theme while the app is open.** The app follows on System only. A choice made in another tab is followed too. Tested in Task 2.
4. **A key pasted as the 64 hex characters Profile copied before `lk1`.** It is accepted and compared in full.
   - A pasted short form (`lk148wm6…dgp3x`) is invalid.
   - A tick on "Send to the directory's key anyway" never survives a new paste.
   - Tested in Task 5.
5. **Focus on a night panel or in the dark theme.** The ring stays at 3:1 or better: the private colour fails there (2.2–2.6:1). Tested in Task 1's contrast table. Task 5's KeyCheck uses `surface-night`, which swaps the ring.

---

### Task 1: tokens for both themes, the fonts and the type scale

**Files:**
- Rewrite: `web/src/styles/tokens.css`
- Modify:
  - `web/src/styles/theme.css` (fonts, sizes, colour utilities, `surface-night`, `glass`)
  - `web/src/styles/index.css` (base type, focus ring, reduced motion)
  - `web/src/styles/components.css` (drop the `.button` `rounded-sm` override; Task 4 restyles buttons)
- Modify: `web/src/main.tsx`, `web/src/vite-env.d.ts:30` (drop the Inter declaration), `web/package.json`, `web/pnpm-lock.yaml`
- Modify: the 11 `text-accent` uses (`grep -rnE "text-accent([^-a-z]|$)" src`; `text-accent-foreground` is not one), the 3 `outline-accent` uses, and `JadeUnlockModal.tsx`'s `text-gray-500`
- Test: `web/src/styles/tokens.test.ts`

**Interfaces:**
- Produces, as CSS variables on `<html>` in both themes, the palette below.
- Produces, as Tailwind colours: `ground surface-quiet night on-private on-night on-night-muted on-night-accent ink-body line divider private private-ink private-tint private-text public public-text warning-tint warning-text warning-strong wordmark tagline focus`, alongside HeroUI's own `background foreground surface muted accent …`.
- Produces `shadow-panel` and the utilities `surface-night`, `warning-box` and `glass`.
- Produces the fonts `font-sans`, `font-display`, `font-mono` and the sizes `text-note text-ui text-reading text-section text-figure text-title-phone text-title text-hero`.

The palette. Values in **bold** are the builder's (from the canvas, or chosen here); the rest are the spec's.

| Token | Light | Dark |
|---|---|---|
| ground | `#E6EDF3` | `#0F1C2A` |
| surface | `#FFFFFF` | `#172A3D` |
| surface-quiet | `#F3F6F9` | `#1E3349` |
| night | `#0F2233` | `#12244A` |
| on-night | **`#FFFFFF`** | **`#E8EFF6`** |
| on-night-muted | **`#C9D6E2`** | `#AFC0D1` |
| on-night-accent | `#A9C2FF` | **`#A9C2FF`** |
| foreground | `#0F2233` | `#E8EFF6` |
| ink-body | `#2C3F50` | `#C3D1DE` |
| muted | `#475A6B` | `#93A6BA` |
| line | `#C5D2DD` | `#2C445E` |
| divider | **`#E6EDF3`** | `#22384F` |
| private (fills) / on-private (text on them) | `#2450D6` / **`#FFFFFF`** | `#2450D6` / **`#FFFFFF`** |
| private-ink (text, rings) | `#2450D6` | `#8FB0FF` |
| private-tint / private-text | `#E3EAFB` / `#1B3FA8` | `#1C2F5C` / `#A9C2FF` |
| public / public-text | `#F6E7C8` / `#6E4700` | `#3A2E14` / `#F3D48A` |
| warning-tint / warning-text / warning-strong | `#FDE6CF` / `#8A3B00` / `#6B2E00` | `#3D2210` / `#FFB27A` / `#FFD2B0` |
| glass | **`rgba(255,255,255,0.55)`** | `rgba(23,42,61,0.55)` |
| stamp-glass | `rgba(255,255,255,0.45)` | `rgba(23,42,61,0.45)` |
| wordmark / tagline | `#0F2233` / **`#0F2233`** | `#EEF3F8` / **`#C3D1DE`** |
| panel-shadow | **`0 30px 60px -44px rgba(15,34,51,0.5)`** | **`0 30px 60px -44px rgba(0,0,0,0.7)`** |
| overlay-shadow | **`0 12px 32px -12px rgba(15,34,51,0.25)`** | **`0 12px 32px -12px rgba(0,0,0,0.6)`** |
| backdrop | **`rgba(15,34,51,0.4)`** | **`rgba(5,10,16,0.6)`** |

HeroUI's variables are declared once, in `:root`, from the palette.
- **Hover rule.** `H(x)` is `color-mix(in oklab, var(x) 88%, var(--foreground))`.
- **Shadows.** `--surface-shadow` and `--field-shadow` are `none`: the spec allows one shadow, `shadow-panel`.
- **Every variable `tokens.css` declares today** stays declared. Its value comes from this table, the palette, or (`--radius`, `--focus-ring`, `--focus-ring-field`) Step 3.

| HeroUI variable | Value |
|---|---|
| `--background` / `-secondary` / `-tertiary` / `-inverse` | `ground` / `surface-quiet` / `line` / `night` |
| `--surface-secondary` / `--surface-tertiary` | `surface-quiet` / `divider` |
| `--overlay`, `--segment` | `surface` |
| `--surface-foreground`, `--overlay-foreground`, `--segment-foreground`, `--default-foreground`, `--field-foreground`, `--surface-secondary-foreground`, `--surface-tertiary-foreground` | `foreground` |
| `--muted-secondary` | `ink-body` |
| `--link`, `--focus` | `private-ink` |
| `--default`, `--table-row-hover`, `--field-background` | `surface-quiet` |
| `--field-placeholder` / `--field-border` | `muted` / `line` |
| `--border` / `--separator` / `--separator-secondary` / `--separator-tertiary` | `line` / `divider` / `divider` / `line` |
| `--accent` / `--accent-foreground` / `--accent-soft` / `--accent-soft-foreground` | `private` / `on-private` / `private-tint` / `private-text` |
| `--success` / `-foreground` / `-soft` / `-soft-foreground` (good news is the private family; the spec has no green) | `private-ink` / `ground` / `private-tint` / `private-text` |
| `--warning` and `--danger` / their `-foreground` / `-soft` / `-soft-foreground` | `warning-text` / `warning-tint` / `warning-tint` / `warning-text` |
| every `-hover` (`--accent-hover`, `--default-hover`, `--field-hover`, the `-soft-hover`s, …) | `H` of its base |

- [ ] **Step 1: Write the failing tests** in `web/src/styles/tokens.test.ts`.
  - Read `tokens.css` and HeroUI's `variables.css` with `node:fs`, as `src/test/wasm.ts` does.
  - HeroUI's file is `realpathSync('node_modules/@heroui/react') + '/../styles/dist/themes/default/variables.css'`.
  - A block's declarations are the `--name: value;` pairs between its selector's `{` and the matching `}`, with comments stripped.

```ts
describe('tokens.css', () => {
  it("declares the spec's palette in both themes", () => {
    // Every row of the palette table above, light from `:root`, dark from `:root[data-theme='dark']`,
    // compared with case and whitespace ignored (prettier rewrites rgba(…)):
    // e.g. light['private-ink'] === '#2450D6', dark['private-ink'] === '#8FB0FF'.
  })
  it('redeclares in the dark block every :root value that holds a colour literal and no var()', () => {
    // a value holds a colour literal when it matches /#[0-9a-f]{3,8}\b|rgba?\(|oklch\(/i
  })
  it("gives a theme-following value to every variable HeroUI's dark theme changes", () => {
    // HeroUI's changed set: the names in the block whose selector contains [data-theme="dark"]
    // (not the data-vibrant-palette one) whose value differs from the block whose selector contains
    // [data-theme="light"] (31 names today). For each: our dark block declares it, or our :root
    // value contains `var(--`.
  })
  it('keeps text at 4.5:1 and focus rings at 3:1 in both themes', () => {
    // WCAG 2 contrast of [text, background] for each theme, with ≥ 4.5:
    //  foreground/ground, foreground/surface, foreground/surface-quiet, ink-body/surface,
    //  muted/ground, muted/surface, muted/surface-quiet, private-ink/ground, private-ink/surface,
    //  private-text/private-tint, public-text/public, warning-text/warning-tint,
    //  warning-strong/warning-tint, warning-text/surface, on-night/night, on-night-muted/night,
    //  on-night-accent/night, on-private/private, ink-body/line (disabled buttons)
    // and with ≥ 3: private-ink/ground, private-ink/surface, on-night-accent/night,
    //  private-ink/warning-tint (rings; the last for controls inside a warning box).
  })
})
```

- [ ] **Step 2: Run** `pnpm exec vitest run src/styles/tokens.test.ts`. Expected: FAIL. There is no dark block, and the light values are the old ones (`--background: #f5f5f5`).

- [ ] **Step 3: Rewrite `tokens.css`.**
  - It stays one `@layer base { … }`.
  - `:root { color-scheme: light; <palette, light>; <HeroUI mapping> }`, then `:root[data-theme='dark'] { color-scheme: dark; <palette, dark> }`.
  - Keep `--radius: 0.5rem` and set `--field-radius: 1rem` (inputs 16 px).
  - Set `--focus-ring: 0 0 0 2px var(--focus)`. `--focus-ring-field` keeps its shape with `var(--focus)`.

- [ ] **Step 4: Run the test again.** Expected: PASS, 4 tests.

- [ ] **Step 5: Fonts.**
  - Run `pnpm remove @fontsource-variable/inter` and `pnpm add @fontsource-variable/bricolage-grotesque@^5.3.0 @fontsource-variable/hanken-grotesk@^5.3.0 @fontsource-variable/jetbrains-mono@^5.3.0`.
  - In `main.tsx`, import `@fontsource-variable/bricolage-grotesque/opsz.css` (weight and optical size, 200–800, so display sizes get the optical size the canvas shows), `@fontsource-variable/hanken-grotesk/wght.css` and `@fontsource-variable/jetbrains-mono/wght.css`. `vite/client` types `*.css`.
  - Remove `declare module '@fontsource-variable/inter'`.

- [ ] **Step 6: Theme and base CSS.**
  - **`theme.css` `@theme`:**
    - `--font-sans: 'Hanken Grotesk Variable', system-ui, sans-serif`
    - `--font-display: 'Bricolage Grotesque Variable', 'Hanken Grotesk Variable', system-ui, sans-serif`
    - `--font-mono: 'JetBrains Mono Variable', ui-monospace, monospace`
    - Sizes as `size / line-height / letter-spacing`: note `0.8125rem/1.4`, ui `0.9375rem/1.5`, reading `1.0625rem/1.55`, section `1.375rem/1.2/-0.01em`, figure `1.875rem/1.1/-0.02em`, title-phone `2.125rem/1.02/-0.03em`, title `2.75rem/1/-0.03em`, hero `4.75rem/0.95/-0.035em`.
    - The old `h1…h4` and `display` sizes stay until their pages are redone.
  - **`theme.css` `@theme inline`:** the colour list above as `--color-<name>: var(--<name>)`, plus `--shadow-panel: var(--panel-shadow)`.
  - **`@utility surface-night`:** `background-color: var(--night); color: var(--on-night); --focus: var(--on-night-accent)`. It also redeclares `--focus-ring` and `--focus-ring-field` with their `tokens.css` definitions: a variable computed on `:root` does not follow a descendant's `--focus`.
  - **`@utility warning-box`:** `background-color: var(--warning-tint); color: var(--warning-strong); --focus: var(--private-ink)`, and the same two redeclarations. `#A9C2FF` on `#FDE6CF` is 1.5:1, so a control inside a warning box on a night panel takes the private ring back.
  - **`@utility glass`:** `background-color: var(--glass); backdrop-filter: blur(22px)`.
  - **`index.css` `@layer base`:**
    - body at `var(--text-ui)` / 1.5 with `font-variant-numeric: tabular-nums`. Hanken's figures are already equal width; Bricolage has `tnum`.
    - `h1, h2, h3 { font-family: var(--font-display) }`.
    - `:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px }`.
    - Under `@media (prefers-reduced-motion: reduce)`, every element's animation and transition durations become `0.01ms !important`.

- [ ] **Step 7: The sweep.**
  - `text-accent` becomes `text-private-ink` (accent text reads 2.2–2.6:1 in dark).
  - `outline-accent` in the two `FOCUS_RING` constants becomes `outline-focus`.
  - `text-gray-500` becomes `text-muted`: the only fixed light colour in `src`, and it would be unreadable in dark.
  - `bg-accent` fills and `text-accent-foreground` stay.
  - Then `grep -rnE "text-accent([^-a-z]|$)|outline-accent|dark:[^ ]|(gray|zinc|slate|neutral|stone)-[0-9]|bg-white|text-black" src --include='*.tsx'`. Expected: no output.

- [ ] **Step 8: Verify.** Run `pnpm test`, `pnpm exec tsc -b`, `pnpm exec eslint src` and `pnpm build`, then `grep -rlE "fonts\.(googleapis|gstatic)" dist index.html src`. Expected: all green, and no grep output.

- [ ] **Step 9: Commit:** `git add` the files above, then `git commit -m "web: the Frosted tokens for both themes, and the fonts bundled"`.

### Task 2: the theme choice, the pre-paint script and the switch

**Files:**
- Create: `web/src/theme/theme.ts`, `web/src/theme/browserTheme.ts`, `web/src/components/ThemeSwitch.tsx`, `web/src/components/icons/SunIcon.tsx`, `MoonIcon.tsx`, `MonitorIcon.tsx`
- Create: `web/scripts/screens.ts`, and `screens/` in `web/.gitignore`
- Modify: `web/index.html` (the script), `web/src/main.tsx`, `web/src/areas/lend/LenderLayout.tsx`, `web/src/areas/borrow/BorrowerLayout.tsx`, `web/src/pages/Landing/components/LandingHeader.tsx`
- Test: `web/src/theme/theme.test.ts`

**Interfaces:**
- Consumes `:root[data-theme='dark']` from Task 1.
- Produces in `theme.ts`:

```ts
export type ThemeChoice = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'
export const THEME_STORAGE_KEY = 'confidential-lending:theme'
export function parseThemeChoice(stored: string | null): ThemeChoice // anything else → 'system'
export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme
export interface ThemeEnv {
  /** localStorage; null where there is none. Its calls may throw. */
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
  /** matchMedia('(prefers-color-scheme: dark)') */
  systemDark: { matches: boolean; addEventListener(type: 'change', listener: () => void): void }
  root: { dataset: DOMStringMap }
  /** Calls `listener` with the key another tab wrote. */
  onStorage(listener: (key: string | null) => void): void
}
export interface ThemeController {
  getChoice(): ThemeChoice
  setChoice(choice: ThemeChoice): void
  subscribe(listener: () => void): () => void
}
export function createThemeController(env: ThemeEnv): ThemeController
```

- Produces in `browserTheme.ts`: `startTheme(): ThemeController`, created once over `window`, and `useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void]` through `useSyncExternalStore`. It reads `window.localStorage` inside try/catch and passes `null` when that throws: with site data blocked, the property access itself throws, before the controller could catch anything, and `startTheme()` runs before the app mounts.
- Produces `ThemeSwitch` (no props).
- Produces `pnpm exec tsx scripts/screens.ts <path>…`: screenshots for Tasks 3 to 6.

- [ ] **Step 1: Write the failing tests** in `theme.test.ts`, with fake envs: an in-memory storage that can be told to throw, a `systemDark` whose `matches` the test flips before firing `change`, and `root = { dataset: {} }`.
  - `parseThemeChoice`: `'light'`, `'dark'` and `'system'` are themselves; `null`, `''`, `'Dark'` and `'blue'` are `'system'`.
  - `resolveTheme`: all six cases.
  - **The controller:**
    - `starts with the stored choice applied`: stored `'dark'` on a light system gives `root.dataset.theme === 'dark'`.
    - `follows the system when storage throws`: `getItem` throws, so the choice is `'system'` and the theme follows `matches`.
    - `works with no storage at all`: with `storage: null` the choice starts as `'system'`, and `setChoice('dark')` still applies `'dark'` for the page.
    - `applies, stores and announces a choice`: `setChoice('light')` gives `'light'` in storage and on `root`, and calls a subscriber once.
    - `keeps a choice the storage refuses`: `setItem` throws, yet `getChoice()` is `'light'` and `root` is `'light'`.
    - `follows a system change on System only`: on `'system'`, flipping `matches` and firing changes `root`; on `'light'` it doesn't.
    - `follows another tab's choice`: storage now holds `'dark'` and `onStorage` fires `THEME_STORAGE_KEY`, so `root` is `'dark'` and subscribers are called.
  - **`the pre-paint script agrees with the module`:**
    - Take the body of `<script data-theme-boot>` from `index.html` and run it as `new Function('localStorage', 'matchMedia', 'document', body)` with fakes.
    - For stored ∈ `[null, 'light', 'dark', 'system', 'blue']` × systemDark ∈ `[false, true]`, the `dataset.theme` it sets equals `resolveTheme(parseThemeChoice(stored), systemDark)`.
    - With a throwing `getItem`, it equals `resolveTheme('system', systemDark)`.
    - The body contains `THEME_STORAGE_KEY`'s text.

- [ ] **Step 2: Run** `pnpm exec vitest run src/theme/theme.test.ts`. Expected: FAIL, because `./theme` does not exist.

- [ ] **Step 3: Implement `theme.ts`, and the script as the first child of `<head>`:**

```html
<script data-theme-boot>
  // The theme before the first paint; src/theme/theme.ts keeps the same rules.
  ;(function () {
    var choice = 'system'
    try {
      var stored = localStorage.getItem('confidential-lending:theme')
      if (stored === 'light' || stored === 'dark') choice = stored
    } catch (e) {}
    var dark = choice === 'dark'
    try {
      dark = dark || (choice === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    } catch (e) {}
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  })()
</script>
```

- [ ] **Step 4: Run the test again.** Expected: PASS.

- [ ] **Step 5: `browserTheme.ts`, the switch, and where it goes.**
  - `main.tsx` calls `startTheme()` before `createRoot`.
  - `ThemeSwitch`:
    - A `Dropdown` whose trigger is a 44 × 44 icon button, `aria-label='Theme'`, showing the icon of the current choice (monitor, sun or moon).
    - Its `Dropdown.Menu` has `selectionMode='single'`, `disallowEmptySelection` and `selectedKeys={[choice]}`.
    - The items are "System", "Light" and "Dark", each with `Dropdown.ItemIndicator`.
    - Picking one calls `setChoice`.
  - The icons follow `CheckIcon.tsx`'s shape: 20 × 20, `stroke='currentColor'`, `aria-hidden`.
    - Sun: `<circle cx='10' cy='10' r='3.5'/>` and rays `M10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1`.
    - Moon: `M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7Z`.
    - Monitor: `<rect x='2.5' y='3.5' width='15' height='10' rx='2'/>` and `M7 17h6M10 13.5V17`.
  - Place the switch at the end of each top bar: beside `WalletButton` in `LenderLayout` and `BorrowerLayout`, and at the right of `LandingHeader`.

- [ ] **Step 6: `scripts/screens.ts`.**
  - Paths come from `argv`; the base URL is `SCREENS_BASE_URL`, defaulting to `http://localhost:5173`.
  - For each path × width (390, 1280) × theme (light, dark):
    - Set the choice with `page.addInitScript(theme => localStorage.setItem('confidential-lending:theme', theme), theme)`: the script runs in the page, so `theme` goes in as its argument.
    - Load the page and wait for network idle.
    - Save a full-page PNG to `screens/<path-slug>-<width>-<theme>.png`.
    - Print the console errors, and every visible `button, [role=button], input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea` smaller than 44 × 44 as `small target: <tag> "<accessible name or text>" <w>×<h>`.

- [ ] **Step 7: Verify.**
  - Run `pnpm test`, `pnpm exec tsc -b` and `pnpm exec eslint src scripts/screens.ts`.
  - With `pnpm dev` running, run `pnpm exec tsx scripts/screens.ts /`.
  - Expected: green, no console errors, and four PNGs whose light and dark differ. Look at them.
  - Then, in a headless page with `colorScheme: 'dark'`, choose Light from the switch and reload. Expected: `document.documentElement.dataset.theme === 'light'` before and after the reload.

- [ ] **Step 8: Commit:** `git add` the files above, then `git commit -m "web: the theme follows the system, with a System, Light and Dark switch"`.

### Task 3: the logo, the icons and the page's metadata

**Files:**
- Create: `web/scripts/brand/outline.py`, generating `web/src/components/brand/outlines.ts`
- Create: `web/src/components/brand/Stamp.tsx`, `Logo.tsx`, `LogoLockup.tsx`
- Create: `web/scripts/brand/appIcon.ts`, `web/scripts/brand/ico.ts`, `web/scripts/brand/render.tsx`
- Generate: `web/public/favicon.svg`, `web/public/icon.svg`, `web/public/favicon.ico`, `web/public/icon-512.png`, `web/public/og-image.png`
- Modify: `web/index.html`, `web/vite.config.ts`, `LenderLayout.tsx`, `BorrowerLayout.tsx`, `LandingHeader.tsx`
- Test: `web/scripts/brand/ico.test.ts`, `web/scripts/brand/assets.test.ts`

**Interfaces:**
- Consumes the fonts in `node_modules` and the tokens `--private-ink`, `--wordmark`, `--tagline` and `--stamp-glass` (Task 1).
- Produces in `outlines.ts`, generated (`// Generated by scripts/brand/outline.py. Do not edit.`):
  - `STAMP_TEXT: string`, a path in the stamp's 300 × 92 units;
  - `WORDMARK`, `TAGLINE` and `ICON_L`, each `{ d: string; width: number; height: number }`, the path moved so that its ink box is `0 0 width height`, at the size given below.
- Produces `Stamp({ texture?: boolean; className?: string })`, `Logo({ className?: string })` and `LogoLockup({ size?: number })` (size is the wordmark's font size in px, default 104).
- The brand components use inline `style` with `var(--…)` and no Tailwind classes, so that `render.tsx` draws them the same outside the app.
- Produces `appIcon(size: 16 | 32 | 512): string`, an SVG document, and `encodeIco(images: { size: number; png: Uint8Array }[]): Uint8Array`.

- [ ] **Step 1: Write the failing tests.** First add `'scripts/**/*.test.ts'` to vitest's `include` in `vite.config.ts`, or they will not run.
  - **`ico.test.ts`:** `encodeIco([{size:16,png:A},{size:32,png:B}])` gives:
    - header `00 00 01 00 02 00`;
    - entry 1 with width and height `16`, 1 plane, 32 bpp, byte size `A.length`, offset `6 + 2*16`;
    - entry 2 with width and height `32`, offset `6 + 32 + A.length`;
    - payloads equal to `A` then `B`;
    - a size of 256 or more written as `0`.
  - **`assets.test.ts`** (files read with `node:fs`; a PNG's size from its IHDR, bytes 16–23):
    - `index.html`'s `<title>` and `og:title` are `Confidential Lending`.
    - `og:image` is `%PUBLIC_URL%/og-image.png?v=3`, and `public/og-image.png` is 1800 × 945, matching `og:image:width` and `og:image:height`.
    - `public/icon-512.png` is 512 × 512.
    - `public/favicon.ico` holds entries of 16 and 32.
    - `public/favicon.svg` and `public/icon.svg` exist and contain no `<text`, no `font-family` and no `var(`.
    - The `<head>` links `/favicon.ico` with `sizes="32x32"` and `/favicon.svg` with `type="image/svg+xml"`.
    - No file in `index.html` or `src/**/*.{css,ts,tsx,html}` (but not the generated `src/wasm/`) contains `fonts.googleapis.com` or `fonts.gstatic.com`.

- [ ] **Step 2: Run** `pnpm exec vitest run scripts/brand`. Expected: FAIL: no `ico.ts`, and the title is still "Simplicity Lending".

- [ ] **Step 3: `outline.py`.**
  - It uses fontTools `instantiateVariableFont`, `SVGPathPen` and `TransformPen`, with 2-decimal numbers.
  - It reads the latin `woff2` files under `web/node_modules/@fontsource-variable/`.
  - `STAMP_TEXT`:
    - `bricolage-grotesque-latin-standard-normal.woff2` at `{opsz: 44, wdth: 75, wght: 800}`, "CONFIDENTIAL" at size 44 with 0.02 em between glyphs.
    - The x axis is scaled so that the run is 248 wide, the run centred on x 150, baseline y 61.
    - The optical size of 44 is what the canvas's Chromium picks for 44 px text: the default of 96 draws visibly lighter letters.
  - `WORDMARK`: `hanken-grotesk-latin-wght-normal.woff2` at `{wght: 900}`, "LENDING", size 100, −0.035 em.
  - `TAGLINE`: Hanken at `{wght: 500}`, "POWERED BY SIMPLICITY", size 16, 0.32 em.
  - `ICON_L`: Hanken at `{wght: 900}`, "L", size 100.
  - Run `python3 scripts/brand/outline.py`, then `pnpm exec prettier --write src/components/brand/outlines.ts`.

- [ ] **Step 4: The components.**
  - **`Stamp`:**
    - `<svg viewBox='0 0 300 92' aria-hidden>` holds, in `currentColor`:
      - `rect x=3 y=3 w=294 h=86 rx=10`, stroke 5;
      - `rect x=12 y=12 w=276 h=68 rx=5`, stroke 2;
      - the `STAMP_TEXT` path, filled.
    - `texture` wraps them in the ink filter, its id from `useId()`:
      - `feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' seed='11'`;
      - `feColorMatrix` with values `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.55`;
      - `feComposite in='SourceGraphic' operator='in'`.
  - **`Logo`** (the top-bar size):
    - `<span role='img' aria-label='Confidential Lending'>`, a flex row with a 10 px gap.
    - The `WORDMARK` path in `var(--wordmark)`, at height `26 * WORDMARK.height / 100` px.
    - Then the `Stamp`, 92 × 28, in `var(--private-ink)`, on `var(--stamp-glass)` with a 6 px radius, rotated −6°, with no texture and no overlap.
  - **`LogoLockup`** (k = size / 104):
    - `role='img'`, `aria-label='Confidential Lending, powered by Simplicity'`.
    - The `WORDMARK` at height `size * WORDMARK.height / 100`, in `var(--wordmark)`.
    - **The frosted stamp:**
      - a box 270k × 83k, absolutely placed with its right edge 112k beyond the wordmark's right and its top 48k above the wordmark's top;
      - rotated −8°, radius 12k, on `var(--stamp-glass)` with `backdrop-filter: blur(7k px)`;
      - shadow `0 12k 28k -14k rgba(15,34,51,0.5)`;
      - holding a textured `Stamp` in `var(--private-ink)`.
    - The `TAGLINE` 0.22 × size below the wordmark, at height `size * TAGLINE.height / 100`, in `var(--tagline)`.

- [ ] **Step 5: `appIcon.ts`, `ico.ts` and `render.tsx`.**
  - **`appIcon(16)`:** a 16 × 16 square, radius 4, fill `#2450D6`, with `ICON_L` in `#FFFFFF` at 0.55 of the side in height, its ink box centred. It is not tilted: a frame cannot be read at 16 px.
  - **`appIcon(32)` and `appIcon(512)`:**
    - A frame tilted −8° about the centre, its side `size / (cos 8° + sin 8°)` so that it fits.
    - Fill `#FFFFFF` (opaque, so the L stays legible on a dark tab bar) and border `#2450D6`.
    - At 32: border 2/32 of the side and radius 8/32.
    - At 512: border 8/112 and radius 26/112, plus an inner border inset 13/112, 2/112 wide, radius 13/112.
    - `ICON_L` in `#2450D6` at 0.43 of the side in height, centred.
  - **`render.tsx`** (run with `pnpm exec tsx --tsconfig tsconfig.app.json scripts/brand/render.tsx`):
    - Write `public/favicon.svg = appIcon(16)` and `public/icon.svg = appIcon(512)`.
    - Screenshot each icon in Chromium at its exact size, with `omitBackground`, into 16 and 32 PNGs, then `favicon.ico` through `encodeIco`, and `icon-512.png`.
    - Render `renderToStaticMarkup(<LogoLockup size={200} />)` into an 1800 × 945 page whose `<style>` is `tokens.css` read from disk, on `background: var(--ground)`, centred with the stamp included. Screenshot it to `og-image.png`.

- [ ] **Step 6: `index.html` and the top bars.**
  - In `index.html`:
    - `<title>` and `og:title` become `Confidential Lending`.
    - The description and `og:description` become `Borrow from an institution and keep the numbers to yourselves: confidential loans on Liquid, powered by Simplicity.`
    - `og:image` gets `?v=3`.
    - The icon links become `<link rel="icon" href="/favicon.ico" sizes="32x32" />` and `<link rel="icon" href="/favicon.svg" type="image/svg+xml" />`.
  - `LenderLayout` and `BorrowerLayout`: `<Logo />` takes the place of the `Simplicity Lending` text. "Lender console" and the nav's `aria-label` stay.
  - `LandingHeader`: `<h1><Logo /></h1>` takes the place of the "Lending" wordmark and "powered by Simplicity". The Beta chip stays.

- [ ] **Step 7: Run** `pnpm exec vitest run scripts/brand`. Expected: PASS.

- [ ] **Step 8: Verify.**
  - Run `pnpm test`, `pnpm exec tsc -b` and `pnpm exec eslint src scripts`.
  - Open `public/og-image.png`, `icon-512.png` and the favicon PNGs, and compare them with the canvas's Logo page. The stamp should overlap about the last two letters, as spec 5.7 says; adjust 112k and 48k if it doesn't, and ledger the values.
  - Run `screens.ts /` in both themes. Expected: the top-bar logo in `#2450D6` on light and `#8FB0FF` on dark, with no console errors.

- [ ] **Step 9: Commit:** `git add` the files above, including the generated assets and `outlines.ts`, then `git commit -m "web: the frosted-stamp logo, its icons and the page's metadata"`.

### Task 4: buttons, PrivacyTag, StatusPill and the components page

**Files:**
- Modify: `web/src/styles/components.css`
- Create: `web/src/components/PrivacyTag.tsx`, `web/src/components/StatusPill.tsx`, `web/src/pages/Components/ComponentsPage.tsx`
- Modify: `web/src/App.tsx`

**Interfaces:**
- Consumes the Task 1 tokens; `Logo`, `LogoLockup` and `Stamp` (Task 3); `ThemeSwitch` (Task 2).
- Produces `PrivacyTag({ kind: 'private' | 'public'; children?: ReactNode })`. Its default label is "Private" or "Public".
- Produces `StatusPill({ tone: 'good' | 'neutral' | 'warning'; icon?: ReactNode; children: ReactNode })`.
- Produces the button variants below through HeroUI's `variant` prop (`UiButton`, `buttonVariants`).
- Produces the page `/dev/components`.
  - It is registered in `App.tsx` only under `import.meta.env.DEV`, its module loaded through the route's `lazy`, so production builds hold neither the page nor its path. The path is therefore not in `RoutePath`.
  - Tasks 5 and 6 add sections to it.

Buttons (spec 5.2). HeroUI's variants only set `--button-bg`, `--button-bg-hover`, `--button-bg-pressed` and `--button-fg`; override those in `@layer components`.

| HeroUI variant | Spec name | Background | Text | Border |
|---|---|---|---|---|
| `primary` | primary | `private` | `on-private` | |
| `secondary` | secondary | `private-tint` | `private-text` | |
| `tertiary` | quiet | `surface-quiet` | `foreground` | |
| `danger` | warning outline (Liquidate, Remove from directory) | transparent | `warning-text` | 1.5 px `warning-text` |
| `danger-soft` | soft warning | `warning-tint` | `warning-text` | |
| any variant, disabled (`:disabled`, `[aria-disabled='true']`, `[data-disabled='true']`) | disabled | `line` | `ink-body` | none, `opacity: 1` |

- Hovers use the `-hover` variables `tokens.css` defines: primary `--accent-hover`, secondary `--accent-soft-hover`, quiet `--default-hover`, soft warning `--danger-soft-hover`. The warning outline hovers to `--warning-tint`.
- Every `.button` is `min-height: 2.75rem`, fully rounded, `padding-inline: 1.375rem`, weight 600.
- `.button--lg` is `min-height: 3.5rem` with `font-size: var(--text-reading)`.
- `.button--icon-only` is `min-width: 2.75rem; padding: 0`.

- **PrivacyTag:** `text-note`, `px-3 py-[3px]`, `rounded-full`, `whitespace-nowrap`. Private is `bg-private text-on-private`; public is `bg-public text-public-text`. One per group of figures (spec 5.2): say so in its doc comment.
- **StatusPill:** `text-note`, `px-3 py-[3px]`, `rounded-full`, with an optional 16 px icon before the text. The tones:
  - good: `bg-private-tint text-private-text`;
  - neutral: `bg-surface-quiet text-ink-body`;
  - warning: `bg-warning-tint text-warning-text`.
- **The components page:** a heading per component, each shown in its variants: the five buttons (including disabled and `isPending`), both tags, the three pills, `Logo`, `LogoLockup` and `ThemeSwitch`. It has a plain `<main>` with the page's `<h1>`.

These components hold no rules for a unit test to pin. Their checks are the type check, lint, and the screenshots with their 44 px report.

- [ ] **Step 1: Write the components page first** with every section listed above, importing `PrivacyTag` and `StatusPill`. Run `pnpm exec tsc -b`. Expected: FAIL, because the modules do not exist.
- [ ] **Step 2: Implement** `PrivacyTag`, `StatusPill`, the button rules and the dev route.
- [ ] **Step 3: Run** `pnpm exec tsc -b` and `pnpm exec eslint src`. Expected: clean.
- [ ] **Step 4: Run** `pnpm exec tsx scripts/screens.ts /dev/components /`. Expected: no console errors on either, and no `small target` lines on `/dev/components` (the landing page is plan 5's). Look at the eight PNGs: every button readable in both themes, and the disabled one line-filled rather than faded.
- [ ] **Step 5: Run** `pnpm build`, then `grep -r "dev/components" dist`. Expected: no output; the page stays out of production builds.
- [ ] **Step 6: Commit:** `git add` the files above, then `git commit -m "web: buttons, privacy tags and status pills of the Frosted system"`.

### Task 5: LendingKey, and KeyCheck with old hex keys accepted (important)

**Files:**
- Rename: `web/src/components/LendingKeyText.tsx` → `web/src/components/LendingKey.tsx`. Update its 10 callers (`grep -rln LendingKeyText src`).
- Modify: `web/src/privateLending/keyText.ts`, `keyText.test.ts`
- Create: `web/src/privateLending/keyCheck.ts`, `keyCheck.test.ts`, `web/src/hooks/useKeyCheck.ts`, `web/src/components/KeyCheck.tsx`
- Modify: `ComponentsPage.tsx`

**Interfaces:**
- Consumes `checkPastedKey`, `PastedKey`, `KeyCodec` and `shortKeyText` (plan 1); `surface-night` and the tokens (Task 1); the buttons (Task 4).
- Produces:

```ts
// LendingKey.tsx
interface LendingKeyProps {
  keyText: string
  /** short: recognition only (`lk1z62a3…dwenk`); full: all 61 characters, wrapping anywhere */
  form?: 'short' | 'full' // default 'short'
  /** the name its owner chose, shown before the key in a <bdi> */
  name?: string
  /** icon (default): an icon button; labelled: a secondary button; none */
  copy?: 'icon' | 'labelled' | 'none'
}
// keyCheck.ts
/** `anywayFor`: the directory key "Send to the directory's key anyway" was ticked for, or null. */
export interface KeyCheckInput { value: string; anywayFor: string | null }
export const initialKeyCheckInput: KeyCheckInput // { value: '', anywayFor: null }
export type KeyCheckAction =
  | { type: 'input'; value: string }
  | { type: 'sendAnyway'; checked: boolean; expectedPubkey: string }
export function keyCheckReducer(state: KeyCheckInput, action: KeyCheckAction): KeyCheckInput
export type KeyCheckView =
  | { state: 'empty'; sendTo: string | null }
  | { state: 'match'; sendTo: string }
  | { state: 'different'; sendTo: null; pastedKeyText: string }
  | { state: 'invalid' | 'own'; sendTo: null }
/** `sendTo`: the x-only key (lowercase hex) a proposal may go to now, or null while sending is blocked. */
export function keyCheckView(pasted: PastedKey, expectedPubkey: string, anywayFor: string | null): KeyCheckView
// useKeyCheck.ts
export function useKeyCheck(args: { expectedPubkey: string; ownPubkey: string | undefined; codec: KeyCodec }):
  { input: KeyCheckInput; dispatch: (action: KeyCheckAction) => void; view: KeyCheckView }
// KeyCheck.tsx
interface KeyCheckProps {
  lenderName: string
  input: KeyCheckInput
  view: KeyCheckView
  onInput: (action: KeyCheckAction) => void
  onProposeToPasted: (keyText: string) => void
}
```

Plan 1's final review ruled that the paste field takes the 64 hex characters Profile copied before `lk1`.

- [ ] **Step 1: Write the failing tests.**
  - **`keyText.test.ts`**, in `checkPastedKey`:
    - `takes the 64 hex characters Profile copied before lk1`: `KEY_1` and `KEY_1.toUpperCase()` against `KEY_1` both give `{ state: 'match', pubkey: KEY_1, keyText: TEXT_1 }`.
    - `refuses hex that is not an x-only key, and a short form`: `'00'.repeat(32)`, `KEY_1.slice(1)` (63 characters) and `shortKeyText(TEXT_1)` give `{ state: 'invalid' }`.
  - **`keyCheck.test.ts`**, a table over `keyCheckView(pasted, KEY_1, anywayFor)`. The `PastedKey` values are written out as literals: the view never decodes. `OTHER` and `OTHER_TEXT` are any other key and its text.

| pasted | anywayFor | expected |
|---|---|---|
| empty | null | `{ state: 'empty', sendTo: null }` |
| empty | `KEY_1` | `{ state: 'empty', sendTo: KEY_1 }` |
| empty | `OTHER` (ticked for the previous lender; `/borrow/:lenderKey` keeps the page) | `{ state: 'empty', sendTo: null }` |
| match `KEY_1` | null | `{ state: 'match', sendTo: KEY_1 }` |
| different `OTHER` | `KEY_1` | `{ state: 'different', sendTo: null, pastedKeyText: OTHER_TEXT }` |
| valid `OTHER` (no directory key; cannot arise here) | `KEY_1` | as different: fails closed |
| invalid | `KEY_1` | `{ state: 'invalid', sendTo: null }` |
| own | `KEY_1` | `{ state: 'own', sendTo: null }` |

  - **`keyCheckReducer`:**
    - `an input clears "anyway"`: from `{ value: '', anywayFor: KEY_1 }`, `input 'x'` gives `anywayFor: null`, and so does `input ''`.
    - `"anyway" applies to an empty field only`: from `{ value: TEXT_1, anywayFor: null }`, `sendAnyway` checked for `KEY_1` leaves `null`; from `{ value: '  ', … }` it sets `KEY_1`, and unchecking sets `null`.

- [ ] **Step 2: Run** `pnpm exec vitest run src/privateLending/keyText.test.ts src/privateLending/keyCheck.test.ts`. Expected: FAIL. The hex cases come back invalid, and `./keyCheck` does not exist.

- [ ] **Step 3: Implement.**
  - **`checkPastedKey`:** after trimming, text matching `/^[0-9a-fA-F]{64}$/` decodes as `{ pubkey: lower, keyText: codec.encodeLendingKey(lower) }`, or is invalid when that throws. The rest is unchanged.
  - **`keyCheckView`:** `sendTo` for a match is the pasted key. For an empty field it is `expectedPubkey.toLowerCase()` when `anywayFor` is that same key, otherwise null.
  - **`useKeyCheck`:** `useReducer` with `keyCheckReducer`; `view` is memoised from `checkPastedKey(input.value, codec, expectedPubkey, ownPubkey)` and `input.anywayFor`. Its `dispatch` adds `expectedPubkey` to a `sendAnyway` action, so `KeyCheck`'s `onInput` takes `{ type: 'sendAnyway'; checked }` without it.

- [ ] **Step 4: Run the tests again.** Expected: PASS, and `pnpm test` green.

- [ ] **Step 5: `LendingKey`.**
  - Every caller keeps its form. `ProfilePage`'s `size='lg'` becomes `copy='labelled'`; the others take the defaults.
  - The short form is mono with `title={keyText}`. The full form is mono with `[overflow-wrap:anywhere]`.
  - **The copy button:**
    - The icon button is `CopyButton` with `aria-label='Copy key'` and a 44 px target (Task 4's rule).
    - Its `aria-describedby` points at the name's `<bdi>` if there is a name, otherwise at the key. A list of keys then announces "Copy key" with whose key it is.
    - The labelled button reads "Copy key", then "Copied".
  - Colours inherit (`currentColor`; the name in `text-muted` outside night panels), so the key reads on `surface-night`.

- [ ] **Step 6: `KeyCheck`.**
  - **Layout:** a `<section className='surface-night rounded-3xl p-[22px] flex flex-col gap-2.5'>`, with these parts:
    - `<label>` "Paste the key <bdi>{lenderName}</bdi> gave you" in weight 600.
    - The input: mono 15 px, `min-h-[52px] rounded-2xl bg-white/10 px-4 text-on-night`. It has `spellCheck={false}`, `autoComplete='off'`, `autoCapitalize='none'` and `aria-describedby` pointing at the message.
    - The message, in `aria-live='polite'`.
  - **The message by `view.state`.** The name is always `<bdi>{lenderName}</bdi>`, never concatenated into a string. Warning boxes are `warning-box rounded-xl p-3`.
    - **match:** "Matches {name}'s key in the directory.", in `text-on-night-accent` with `CheckIcon`.
    - **empty:** a warning box, "Anyone can publish the name {name}. If this isn't {name}'s key, someone else will read your proposal and could accept it.", then a native checkbox inside its label, "Send to the directory's key anyway", checked while `view.sendTo !== null`. The label is at least 44 px high.
    - **different:** a warning box, "**This is a different key.** Don't propose here.", then a `secondary` button "Propose to the key you pasted instead", which calls `onProposeToPasted(view.pastedKeyText)`.
    - **invalid:** a warning box, "**Not a valid lending key.** A character is probably wrong: check it against the key {name} gave you."
    - **own:** a warning box, "**This is your own key.** You can't propose a loan to yourself."
  - Add a KeyCheck section to the components page.
    - It gets the codec from `getPrivateLendingWasm()` (`src/privateLending/wasm.ts`) in an effect, and renders once it has loaded.
    - The directory key is `wasm.decodeLendingKey('lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x')`, the `TEXT_1` that `keyText.test.ts` uses.
    - The lender is named "Acme Capital".
    - It also shows a `LendingKey` in each form.

- [ ] **Step 7: Verify.**
  - Run `pnpm test`, `pnpm exec tsc -b` and `pnpm exec eslint src`.
  - Run `screens.ts /dev/components`.
  - In a headless page, paste in turn: `TEXT_1`, nothing (tick the box), `OTHER`, `TEXT_1` with one character changed, and `KEY_1` as hex. Expected: the five messages above, with the right one shown each time and the box unticked after each paste. Focus the input and check that its ring is `#A9C2FF`.

- [ ] **Step 8: Commit:** `git add` the files above, then `git commit -m "web: LendingKey in short and full forms, and the KeyCheck paste field"`.

### Task 6: Figure, TermsBar and OutsiderView

**Files:**
- Create: `web/src/components/Figure.tsx`, `web/src/components/TermsBar.tsx`, `web/src/components/OutsiderView.tsx`
- Modify: `web/src/utils/format.ts` (export `groupDecimalText`), `web/src/privateLending/lenderTerms.ts` (`describePairTerms`), `ComponentsPage.tsx`
- Test: `web/src/utils/format.test.ts` (new), `web/src/privateLending/lenderTerms.test.ts`

**Interfaces:**
- Consumes `PairTermsInput`, `formatAprBps` and `maxPrincipalPerCollateralToDisplay` (`lenderTerms.ts`); `formatAmount`; `PairAsset`; `PrivacyTag` (Task 4).
- Produces:

```ts
export function groupDecimalText(text: string): string // '6200.5' → '6,200.5'
export function describePairTerms(pair: PairTermsInput, principal: PairAsset, collateral: PairAsset): string[]
interface FigureProps { label: ReactNode; value: ReactNode; note?: ReactNode; layout?: 'fact' | 'stat' }
interface TermsBarProps { title: ReactNode; pair: PairTermsInput; principal: PairAsset; collateral: PairAsset; note?: ReactNode }
interface OutsiderRow { label: string; value: ReactNode; hidden: boolean }
interface OutsiderViewProps { rows: OutsiderRow[]; title?: string } // default "What everyone else sees"
```

- [ ] **Step 1: Write the failing tests.**
  - **`format.test.ts`:** `groupDecimalText` maps `'6200'` → `'6,200'`, `'6200.5'` → `'6,200.5'`, `'1234567.891'` → `'1,234,567.891'`, `'0.5'` → `'0.5'` and `'12'` → `'12'`.
  - **`lenderTerms.test.ts`:**
    - The assets are `{ id: 'aa'.repeat(32), decimals: 3, symbol: 'TEST' }` (principal) and `{ id: 'bb'.repeat(32), decimals: 8, symbol: 'tL-BTC' }`.
    - `describePairTerms` with `min_apr_bps: 600`, `max_principal_per_collateral: '6200000'`, terms 30 to 180, and principal `'100000'` to `'5000000'` gives `['APR at least 6 %', 'Up to 6,200 TEST per tL-BTC', '30 to 180 days', '100 to 5,000 TEST']`.
    - With equal ends: a term of 1 to 1 gives `'1 day'`, 90 to 90 gives `'90 days'`, and principal `'5000000'` to `'5000000'` gives `'5,000 TEST'`.
    - A rate of `'6200500'` gives `'Up to 6,200.5 TEST per tL-BTC'`.

- [ ] **Step 2: Run** `pnpm exec vitest run src/utils/format.test.ts src/privateLending/lenderTerms.test.ts`. Expected: FAIL, because neither function exists.

- [ ] **Step 3: Implement both.**
  - `groupDecimalText` splits on `.` and reuses `formatDecimalParts`.
  - `describePairTerms` uses `formatAprBps`, `maxPrincipalPerCollateralToDisplay` with `groupDecimalText`, and `formatAmount`.

- [ ] **Step 4: Run them again.** Expected: PASS.

- [ ] **Step 5: The components.** All three follow the canvas.
  - **`Figure`** (Lend-Review and Lend-Proposals):
    - **`fact`:** label `text-note text-muted`, value `font-display text-2xl font-semibold` (24 px), optional note `text-note text-muted`, then a `divider` rule beneath.
    - **`stat`:** value `font-display text-figure font-semibold` (30 px), then label `text-sm text-muted`.
  - **`TermsBar`:**
    - A wrapping row, `bg-surface-quiet px-6 py-4 text-sm`, gaps 10 px × 22 px.
    - It holds `<PrivacyTag kind='public' />`, the title in weight 600, each of `describePairTerms(…)` as a span, and then the note in `text-muted`.
  - **`OutsiderView`:**
    - `bg-surface-quiet rounded-[18px] p-4`, with the title in weight 600 and a public tag in its header row.
    - A two-column grid at 14 px: the label in `text-muted`, the value right-aligned in weight 600.
    - A hidden value is `aria-hidden` with `blur-[6px] select-none` and is followed by `<span className='sr-only'>hidden</span>`. Spec 5.1: the visible label says what it is.
  - Add all three to the components page with the canvas's examples (Propose's outsider panel, Proposals' terms bar, Review's facts), drawn from `NETWORK_CONFIG`'s assets.

- [ ] **Step 6: Verify the phase.**
  - Run `pnpm test`, `pnpm exec tsc -b`, `pnpm exec eslint .` and `pnpm build`.
  - Run `grep -rlE "fonts\.(googleapis|gstatic)" dist`. Expected: no output.
  - Run `grep -rnE "dark:[^ ]" src --include='*.tsx'`. Expected: no output.
  - Run `screens.ts /dev/components / /lend /borrow`.
  - Expected on `/dev/components` and `/`: no console errors, and no `small target` lines on `/dev/components`.
  - On `/lend` and `/borrow`: errors from requests to the stack, which is not running, are expected. `small target` lines there belong to plans 3 to 5. List both in the ledger.

- [ ] **Step 7: Commit:** `git add` the files above, then `git commit -m "web: figures, the terms bar and the outsider view"`.

**Then stop and hand over:** the owner checks `/dev/components` and the three areas at 390 and 1280 px in both themes in the design session, and reads the Task 3 assets.
