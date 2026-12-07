# The landing page and the docs: implementation plan (plan 5 of 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal.** Rebuild the landing page as spec 6.1 and the canvas draw it, make one last pass over every screen, and bring the user guide and its screenshots up to date with the redesigned app.

**Architecture.**
- **The landing page.** Its words live in one pure module, `web/src/pages/Landing/landingContent.ts`, tested against the copy rules (5.5) and the anchors. The sections are small views over that module, built from the shared components (`PrivacyTag`, the blurred value of `OutsiderView`) and plan 2's tokens.
- **The final pass** fixes what is still out of line across the app: dialog titles against 5.6, and targets or overflow that `scripts/screens.ts` reports.
- **The docs.** The guide is rewritten where plans 3 and 4 changed the app. A script takes its screenshots from the dev fixtures, so they can be taken again without a wallet or an indexer.

**Tech stack.** React 19, React Router 7, HeroUI v3, Tailwind v4 with plan 2's tokens, vitest (node), Playwright through `scripts/screens.ts`, and Docusaurus for `docs/`.

**Spec.** `docs/superpowers/specs/2026-12-02-confidential-lending-redesign-design.md`, sections 5.1, 5.2, 5.5, 5.6, 6.1, 7 and 9 (items 5 and 6). Earlier plans already met the rest of 6.1: plan 2 did the page title, meta description, social image and favicon (900cf41). Dialogs become a bottom Drawer on phones through `UiModal` (6.4). Plan 3 ruled that the wallet gate stays (6.5).

**Canvas.** The "Landing" board (`project/Landing.dc.html`) and "Dark theme / Landing" of the design artifact `8d898b5e-6a37-4b79-ba21-a13f078ee935`. Its text is quoted in this plan wherever a task needs it, so implementers do not need the artifact.

## Global Constraints

**Spec, canvas and wording.**
- The spec beats the canvas.
- Where the spec names no label, the canvas's wording wins over today's.
- Today's landing sections that 6.1 does not list are removed: Why Simplicity, the comparison table, Get started and the demo video.

**Copy (5.5).**
- The landing may say only what 5.5 allows.
- Nothing may say "anonymous", "unlinkable", "nobody knows", "invisible", "untraceable", or that a borrower's lender cannot be identified.
- "Anonymity" appears only in the "Not promised" column.

**Words for actions (5.6).**
- These names are the same on the button, in the confirmation (the dialog's title) and in the result: Lock collateral and send · Cancel and take collateral back · Accept and lend · Receive <amount> · Repay / Pay <amount> · Claim <amount> · Claim repayment · Liquidate · Sign and publish · Remove from directory · Copy key · Copy link to propose to you.
- The landing's entrances are "Borrow" and "Open the lender console".

**Colour and type.**
- Colour comes from tokens only, with no hex and no `dark:` (`src/styles/fixedColours.test.ts` enforces it).
- Fonts come through `font-display`, `font-sans` and `font-mono`.
- Figures use tabular numbers.
- The hero headline is `text-hero` (76 px) from `sm`, and `text-title` on a phone.
- Section titles are `text-title-phone sm:text-title`.
- **Glass:** the `glass` utility is used only on the landing's "What everyone else sees" view (5.1). Its border is the new `border-glass-line`.
- **New tokens** (Task 1), declared in both theme blocks of `src/styles/tokens.css` and mapped in `theme.css` as `--color-hero-figure` and `--color-glass-line`. The values are the canvas's:
  - `--hero-figure`: light `rgba(36, 80, 214, 0.16)`, dark `rgba(58, 100, 232, 0.32)` (the large figures behind the views);
  - `--glass-line`: light `rgba(255, 255, 255, 0.9)`, dark `rgba(169, 194, 255, 0.25)` (the glass view's border).
- **Shadow:** `shadow-panel` stays on Propose's and Repay's right-hand panels only, so the landing's private view has none (5.1: "One shadow, for the summary or action panel beside a form").

**Layout (6.1, 7).**
- Content is at most 1200 px wide.
- Every landing grid collapses to one column on a phone (`grid-cols-[repeat(auto-fit,minmax(min(Npx,100%),1fr))]`, with N as each task gives it).
- No page scrolls sideways at 390 px.
- Targets are at least 44 px.
- Text is at least 4.5:1.

**Motion (7).**
- Motion appears only where it shows a change, and `prefers-reduced-motion` turns it off.
- The landing has no scroll reveals and no shrinking header, so `Reveal`, the header's scroll effect and `framer-motion` all go.

**Scope.**
- `src/privateLending` does not change.
- The lender console and the borrower app change only where Task 3 says.

**Environment.**
- No indexer, wallet or regtest stack runs here; do not start Docker or the indexer.
- Check screens with `SCREENS_BASE_URL=http://localhost:5199 pnpm exec tsx scripts/screens.ts …` against `pnpm dev --port 5199 --strictPort`, started in the background.
- Never stop the process on port 5173.
- `scripts/demo/demo.spec.ts` type-checks but cannot be run here.

**Files.**
- Never commit `Bob.seed`, `crates/contracts/tests/lending_security_audit.rs` or `docs/security/2026-11-02-public-lending-expired-offer.md`.
- Never read `Bob.seed` or `web/.env.local`.
- Commits are `web: …` or `docs: …`, one per task, and end with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `pnpm`, `grep` and the probes run in `web/`; the `git` commands run from the repository root.

## Review Focus

Each item gets a test or check in the task that owns it.

1. **The landing at 390 px.**
   - Risk: the 168 px background figures and the views' 420 px columns make the page scroll sideways.
   - Expected: no overflow, and every grid is one column.
   - Check: `screens.ts /` at 390, in Tasks 1 and 2.
2. **The landing on a network other than testnet.**
   - Risk: regtest or Liquid say "testnet", or link to test assets.
   - Expected: the tag and the footer name the network the app runs on, and only testnet links to the faucet.
   - Check: the `landingNetwork` tests, in Task 2.
3. **Screen readers on the landing.**
   - Expected:
     - one `h1`, the headline;
     - the background figures and the blurred values are `aria-hidden`;
     - each blurred value is announced as "hidden";
     - the logo link is named "Confidential Lending".
   - Check: the accessibility probe, in Tasks 1 and 2.
4. **The landing in the dark theme.**
   - Expected: the glass view over the large figures stays readable, with labels in `text-muted` and values in `text-foreground`.
   - Check: the dark 1280 and 390 screenshots, looked at, in Task 1.
5. **The guide naming a label the app no longer shows.**
   - Risk: a reader follows **Cancel** or **Repay opens a form**, and finds neither.
   - Expected: every bold label in the guide is on a screen today.
   - Check: the label check, in Task 4.

## Rulings made in this plan

- **The header.** It follows the canvas:
  - the logo, the anchors (What's hidden, How it works, Lenders, Docs), the network tag, and the theme switch, which spec 5.1 puts in every top bar;
  - the entrances are in the hero and under If you borrow / If you lend, not in the header;
  - below 1024 px, the anchors move into the existing menu Drawer;
  - the header is not sticky;
  - the Beta chip goes, and the network tag takes its place.
- **The network tag and the footer sentence follow `VITE_NETWORK`.** The canvas's "Liquid testnet demo" would be false on regtest or on Liquid.
- **The example loan** in the hero is the canvas's, verbatim: 5,000 USDt against 0.085 L-BTC with Acme Capital. It is an illustration, not the wallet's data.
- **"Side by side and equal" (6.1).** Both entrances have the same height and padding, side by side. "Borrow" is primary, and "Open the lender console" is a surface button, as the canvas draws them.
- **Section ids.** They are `hidden`, `how` and `lenders`. The "Lenders" anchor goes to If you borrow / If you lend, as in the canvas.
- **The landing's private view has no shadow**, though the canvas draws one: 5.1 keeps the one shadow for the panel beside a form.
- **Headings.** The two section titles are `h2`s in `text-title-phone sm:text-title` (the canvas's 48 px). "If you borrow" and "If you lend" are `h2`s too, since their section has no title, in `text-title-phone` at every width (the canvas's 36 px `h3`s).
- **Dated records stay as written.** `deployment/demo-release.md` and the manual test results describe the 2026-11-02 release, so they are not rewritten. `docs/README.md`'s one-line description of the guide is.
- **Dialog titles.** "Send your proposal" becomes "Lock collateral and send", and "Receive your principal" becomes the dialog's "Receive <amount>" label (5.6: the same name in the confirmation).
- **Screenshots.**
  - They come from the dev fixtures (`/dev/lend/*`, `/dev/borrow/*`) and the landing.
  - Each is taken at 1280 × 900 in the light theme, viewport only, as PNG, into `docs/static/img/guide/`.
  - The fixtures show made-up lenders and loans. The owner can retake them from the real stack with the same script.

---

### Task 1: The landing's sections

**Flagged important:** it builds the page every visitor sees first, and the later tasks build on its content module. It gets its own review.

**Files:**
- **Create:**
  - `web/src/pages/Landing/landingContent.ts` and `landingContent.test.ts`;
  - in `web/src/styles/tokens.css` (both theme blocks) and `theme.css`, the tokens `--hero-figure` and `--glass-line` (Global Constraints);
  - `web/src/components/HiddenValue.tsx`;
  - `web/src/pages/Landing/components/LandingHero.tsx` and `LoanViews.tsx`;
  - `web/src/pages/Landing/components/WhatIsHidden.tsx`, `LoanSteps.tsx` and `RolesSection.tsx`.
- **Modify:**
  - `web/src/pages/Landing/index.tsx`;
  - `web/src/components/OutsiderView.tsx`, which uses `HiddenValue`;
  - `web/src/pages/Landing/components/LandingHeader.tsx`: one line only, the logo's `<h1>` becomes a `<span>`. Task 2 rebuilds the header;
  - `web/package.json` and `pnpm-lock.yaml`: `pnpm remove framer-motion`.
- **Delete:**
  - `web/src/pages/Landing/components/Hero.tsx`, `HeroDemoVideo.tsx`, `WhySimplicity.tsx`, `HowItWorks.tsx`, `ComparisonTable.tsx`, `GetStarted.tsx` and `Reveal.tsx`;
  - `web/public/hero-demo.mp4`.

**Interfaces:**
- **Consumes:**
  - `PrivacyTag` (`kind: 'private' | 'public'`, `children?`);
  - `RoutePath.Borrow` and `RoutePath.Lend`;
  - `ExternalLink.Docs`;
  - `buttonVariants` from `@heroui/react`.
- **Produces** (`landingContent.ts`):

  ```ts
  export const SECTION_IDS = { hidden: 'hidden', how: 'how', lenders: 'lenders' } as const
  export const ANCHORS: { label: string; href: string }[]  // What's hidden → #hidden, How it works → #how, Lenders → #lenders, Docs → ExternalLink.Docs
  export const HERO: { headline: string; subline: string }
  export const EXAMPLE_LOAN: {
    lender: string                                   // 'Acme Capital'
    figures: [string, string]                        // ['5,000 USDt', '0.085 L-BTC']
    rows: { label: string; value: string }[]         // the canvas's five rows
    status: string                                   // 'Active; created at block 2,714,006'
  }
  export type HiddenGroup =
    | { kind: 'private' | 'public'; tag: string; items: string[] }
    | { kind: 'not-promised'; tag: string; text: string }
  export const HIDDEN_GROUPS: HiddenGroup[]
  export const LOAN_STEPS: { title: string; text: string }[]
  export const ROLES: { title: string; text: string; action: { label: string; to: RoutePath; primary: boolean } }[]
  ```

  and `HiddenValue({ children }: { children: ReactNode })`: the blurred, `aria-hidden` value followed by an `sr-only` "hidden".

**The canvas's copy, verbatim** (used as the content's values):
- **Headline:** "Borrow from an institution. Keep the numbers to yourselves."
- **Sub-line:** "Your loan's amounts, assets, rate and term are hidden on Liquid. Only you and your lender can open them, in your own browsers."
- **Example rows:** Collateral 0.085 L-BTC · Principal 5,000 USDt · Repayment 5,086.30 USDt · Rate 7.0 % APR · Term ends 2 March 2027. The status row, shown clear in both views, is "Active; created at block 2,714,006".
- **View titles:** "What everyone else sees" (Public) and "What you and Acme Capital see" (Private).
- **What's hidden:** the section title is "Exactly what is hidden, and what isn't."
  - **"Only you and your lender"** (private):
    - Collateral, principal and repayment, their assets and amounts
    - The rate, which follows from them
    - Installments, what's still owed, collateral released
    - The term, until a liquidation
    - Your private messages
  - **"Everyone"** (public):
    - That a private loan exists, and when it was created
    - Each of its later transactions
    - Lenders' names, keys and published terms
  - **"Not promised":** "Anonymity. Anyone can see that loans exist and follow their transactions on-chain. What they cannot read is the terms."
- **How a loan runs:**
  1. **The borrower proposes**: "They lock collateral with a proposal addressed to one lender's key. Until it's accepted, they can cancel and take it back."
  2. **The lender accepts**: "The lender opens the proposal, checks it against their terms, and lends the principal. Nothing is accepted automatically."
  3. **The borrower repays**: "In installments or all at once. Each installment gives back its share of the collateral."
  4. **Or the lender liquidates**: "If the loan is still unpaid after its term, the lender takes the collateral it still holds."
- **If you borrow:** "Pick a lender from the directory and propose a loan within their published terms. Until they accept, you can cancel and take your collateral back. Repay in installments and get collateral back as you pay." The action is **Borrow** (primary).
- **If you lend:** "Publish your terms once and review every proposal yourself; nothing is accepted automatically. Your book stays private: competitors see no amounts, assets or rates. Share your key or your link with clients: a lookalike can copy your name, not your key." The action is **Open the lender console** (surface).

- [ ] **Step 1: Write the failing tests** in `landingContent.test.ts`:

  ```ts
  describe('the landing content', () => {
    it('points every in-page anchor at a section', () => {
      const inPage = ANCHORS.filter(a => a.href.startsWith('#')).map(a => a.href.slice(1))
      expect(inPage).toEqual(['hidden', 'how', 'lenders'])
      expect(inPage.every(id => Object.values(SECTION_IDS).includes(id as never))).toBe(true)
      expect(ANCHORS.at(-1)).toEqual({ label: 'Docs', href: ExternalLink.Docs })
    })
    it('claims only what 5.5 allows', () => {
      const text = JSON.stringify([HERO, EXAMPLE_LOAN, HIDDEN_GROUPS, LOAN_STEPS, ROLES])
      expect(text).not.toMatch(/anonymous|unlinkab|nobody knows|invisible|untraceable/i)
      expect(text.match(/anonymity/gi)).toHaveLength(1)
      const notPromised = HIDDEN_GROUPS.find(g => g.kind === 'not-promised')
      expect(notPromised && 'text' in notPromised && notPromised.text).toMatch(/^Anonymity\. /)
    })
    it("says what a lookalike can't copy, where lenders read it (6.1)", () => {
      expect(ROLES[1].text).toContain(
        'Share your key or your link with clients: a lookalike can copy your name, not your key.',
      )
      expect(ROLES.map(r => r.action.label)).toEqual(['Borrow', 'Open the lender console'])
    })
    it('shows the same rows in both views, figures matching the large ones', () => {
      expect(EXAMPLE_LOAN.rows.map(r => r.label)).toEqual(['Collateral', 'Principal', 'Repayment', 'Rate', 'Term ends'])
      expect(EXAMPLE_LOAN.rows.map(r => r.value)).toEqual(expect.arrayContaining(EXAMPLE_LOAN.figures))
    })
  })
  ```

- [ ] **Step 2: Run** `pnpm exec vitest run src/pages/Landing/landingContent.test.ts`. Expected: FAIL, "Cannot find module './landingContent'".

- [ ] **Step 3: Write `landingContent.ts`** with the canvas's copy above, and `HiddenValue.tsx`.
  - `HiddenValue` moves `OutsiderView`'s blurred span as it is: `aria-hidden='true' className='blur-[6px] select-none'`, then `<span className='sr-only'>hidden</span>`.
  - `OutsiderView` then renders `<HiddenValue>{value}</HiddenValue>`.

- [ ] **Step 4: Run** the test again. Expected: PASS (4 tests).

- [ ] **Step 5: Add the two tokens.** Add `--hero-figure` and `--glass-line` to both theme blocks of `tokens.css`, with the values in Global Constraints, and `--color-hero-figure: var(--hero-figure)` and `--color-glass-line: var(--glass-line)` to `theme.css`, beside `--color-line`. Run `pnpm exec vitest run src/styles`. Expected: PASS, so the dark block still redeclares every light token.

- [ ] **Step 6: Build the sections from the content.** Map the canvas's layout onto tokens.
  - **`LandingHero`** is a `<section>`, `relative overflow-x-clip`, with `max-w-[1200px] mx-auto`, padding `px-4 sm:px-8 pt-16 pb-24`, and a centred column (`gap-14`). It holds the following.
    - **The large figures:** `EXAMPLE_LOAN.figures`, stacked, `aria-hidden`, `absolute` behind the views (about 330 px from the top on desktop). They are `font-display font-bold`, `text-[88px] sm:text-[168px]`, `leading-[0.95] tracking-[-0.04em]`, `text-hero-figure`, `whitespace-nowrap`, `pointer-events-none select-none`.
    - **The `h1`:** `font-display font-bold text-title sm:text-hero`, `text-balance`, and `max-w-[820px]` for the headline's block.
    - **The sub-line:** `text-lg sm:text-xl text-ink-body`, `max-w-[36em]`.
    - **The two entrances:** `Link`s side by side (`flex flex-wrap justify-center gap-3`). Both are `min-h-13 px-7 rounded-full font-semibold`. Borrow is `buttonVariants({ variant: 'primary' })`; the console is `bg-surface text-foreground`.
    - **`LoanViews`.**
  - **`LoanViews`** is a grid, `grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] gap-5`, of two `<section>`s. Each has an `h2` title in `font-display font-semibold text-section`, a `PrivacyTag`, and a `dl` of the five rows plus Status. Labels are `text-muted`, and values `text-xl font-semibold tabular-nums`.
    - **The public view:** `glass rounded-3xl border border-glass-line p-7`. Each row's value is `<HiddenValue>`, and Status is clear.
    - **The private view:** `bg-surface rounded-3xl p-7`, titled "What you and Acme Capital see" from `EXAMPLE_LOAN.lender`, with every value clear.
  - **`WhatIsHidden`** is `<section id={SECTION_IDS.hidden}>`, full-bleed `bg-surface`, with an inner `max-w-[1200px]` and `py-24`.
    - Its `h2` uses the section-title classes.
    - Its grid is `minmax(min(320px,100%),1fr)`.
    - The private and public groups are `bg-background rounded-3xl p-7`, with `PrivacyTag` showing the group's tag and a `ul` (`list-disc pl-5`).
    - The not-promised group is `border border-line rounded-3xl p-7`, with an outline pill (`border border-muted text-muted rounded-full px-3 py-[3px] text-note`) and its paragraph.
  - **`LoanSteps`** is `<section id={SECTION_IDS.how}>` with an `h2` and an `ol` (`list-none`).
    - The grid is `minmax(min(250px,100%),1fr)`.
    - Each item is `bg-surface rounded-3xl p-6`. Its number is `font-display font-bold text-[40px] leading-none text-private-ink`, its title `font-semibold`, and its text `text-[15px] text-ink-body`.
  - **`RolesSection`** is `<section id={SECTION_IDS.lenders}>`.
    - The grid is `minmax(min(440px,100%),1fr) gap-12`.
    - Each role has an `h2` (`font-display font-bold text-title-phone`), its paragraph in `text-ink-body`, and its action styled like the hero's entrances.
  - **`index.tsx`.**
    - It renders `<main className='bg-background text-foreground min-h-screen'>` containing `LandingHeader`, then `LandingHero`, `WhatIsHidden`, `LoanSteps` and `RolesSection`, then `LandingFooter`.
    - Delete the old components and the video, then run `pnpm remove framer-motion`.
    - In `LandingHeader`, the logo's `<h1>` becomes a `<span>`.

- [ ] **Step 7: Verify.**
  - Run `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts && pnpm build`. Expected: all pass. `fixedColours.test.ts` passes, so no hex and no `dark:` were added, and the build passes without `framer-motion` and the video.
  - Run `grep -rn "framer-motion\|hero-demo" src package.json`. Expected: no output.

- [ ] **Step 8: Screens.** Run `SCREENS_BASE_URL=http://localhost:5199 pnpm exec tsx scripts/screens.ts /`.
  - Expected: no `overflow` line and no `console error`. `small target` lines may still list the old header's and footer's links, which Task 2 replaces; list them in the report.
  - Look at `screens/root-1280-light.png`, `-1280-dark.png` and `-390-dark.png`. Expected:
    - the two views side by side at 1280 and stacked at 390;
    - the large figures behind them, faint;
    - the labels on the glass view readable in both themes (Review Focus 4).

- [ ] **Step 9: Run the accessibility probe** (Review Focus 3) against the dev server:

  ```bash
  pnpm exec tsx -e "(async () => { const { chromium } = await import('@playwright/test'); const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 900 } }); await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' }); console.log(await p.locator('h1').count(), JSON.stringify(await p.locator('h1').innerText())); console.log(await p.locator('.sr-only', { hasText: /^hidden$/ }).count()); console.log(await p.locator('[aria-hidden=true]', { hasText: '0.085 L-BTC' }).count() >= 2); await b.close() })()"
  ```

  Expected: `1 "Borrow from an institution. Keep the numbers to yourselves."`, then `5`, then `true`.

- [ ] **Step 10: Commit.**

  ```bash
  git add -A web/src/pages/Landing web/src/components/HiddenValue.tsx web/src/components/OutsiderView.tsx web/src/styles/tokens.css web/src/styles/theme.css web/public/hero-demo.mp4 web/package.json web/pnpm-lock.yaml
  git commit -m "web: the landing page's sections, from the two views of one loan to who it is for"
  ```

---

### Task 2: The landing's header and footer

**Files:**
- **Modify:**
  - `web/src/pages/Landing/landingContent.ts` and its test (`landingNetwork`);
  - `web/src/pages/Landing/components/LandingHeader.tsx` (rebuilt);
  - `web/src/pages/Landing/components/LandingFooter.tsx` (rebuilt).
- **Delete:** `web/src/pages/Landing/components/LandingContainer.tsx`, if nothing imports it.

**Interfaces:**
- **Consumes:**
  - from Task 1, `ANCHORS` and `SECTION_IDS`;
  - `Logo` (`role='img'`, `aria-label='Confidential Lending'`);
  - `ThemeSwitch`;
  - `env.VITE_NETWORK` (`'liquid' | 'liquidtestnet' | 'regtest'`);
  - `ExternalLink.Docs`, `.GitHub` and `.Faucet`;
  - HeroUI's `Drawer`, as the header uses it today.
- **Produces:** `landingNetwork(network: 'liquid' | 'liquidtestnet' | 'regtest'): { tag: string; footer: string; testAssets: boolean }`.

- [ ] **Step 1: Write the failing test** in `landingContent.test.ts`:

  ```ts
  describe('landingNetwork', () => {
    it('is the canvas on Liquid testnet', () => {
      expect(landingNetwork('liquidtestnet')).toEqual({
        tag: 'Liquid testnet demo',
        footer: 'A demo on Liquid testnet, built with SimplicityHL contracts. Use test wallets and test assets.',
        testAssets: true,
      })
    })
    it('names regtest, with no faucet', () => {
      expect(landingNetwork('regtest')).toEqual({
        tag: 'Regtest demo',
        footer: 'A demo on a local regtest network, built with SimplicityHL contracts. Use test wallets and test assets.',
        testAssets: false,
      })
    })
    it('says nothing of a test or a demo on Liquid', () => {
      const liquid = landingNetwork('liquid')
      expect(liquid).toEqual({ tag: 'Liquid', footer: 'Confidential loans on Liquid, built with SimplicityHL contracts.', testAssets: false })
      expect(JSON.stringify(liquid)).not.toMatch(/test|demo/i)
    })
  })
  ```

- [ ] **Step 2: Run** `pnpm exec vitest run src/pages/Landing/landingContent.test.ts`. Expected: FAIL, "landingNetwork is not a function" or a missing export.

- [ ] **Step 3: Implement `landingNetwork`** in `landingContent.ts`.

- [ ] **Step 4: Run** the test. Expected: PASS (7 tests).

- [ ] **Step 5: Rebuild the header and footer.**
  - **`LandingHeader`** is a `<header>` (not sticky) with `max-w-[1200px] mx-auto px-4 sm:px-8 py-5`, laid out `flex items-center justify-between gap-4`.
    - **The logo:** a `Link` to `RoutePath.Landing` around `<Logo />`, at least 44 px high.
    - **From `lg`:** a `<nav aria-label='On this page'>` with `ANCHORS` as links (`min-h-11 inline-flex items-center font-medium text-[15px]`). Docs, like every external link on the page, opens in a new tab with `rel='noopener noreferrer'`. Then the network tag (`bg-surface text-muted rounded-full px-3 py-[5px] text-note`, from `landingNetwork(env.VITE_NETWORK).tag`), then `ThemeSwitch`.
    - **Below `lg`:** the tag from `sm`, `ThemeSwitch`, and the existing "Menu" `Drawer`, which holds the same anchors. Selecting an anchor closes the Drawer.
    - **Removed:** the scroll effect, the Beta chip, and the header's Borrow, Lender console, About Simplicity and Get test funds links.
  - **`LandingFooter`** is a `<footer>` with `max-w-[1200px] mx-auto px-4 sm:px-8 pt-7 pb-10`, laid out `flex flex-wrap justify-between gap-4 text-sm text-muted`.
    - It holds `landingNetwork(...).footer`, then links (`min-h-11 inline-flex items-center`): **Docs** (`ExternalLink.Docs`), **Source** (`ExternalLink.GitHub`), and, when `testAssets`, **Get test assets** (`ExternalLink.Faucet`).
  - Delete `LandingContainer.tsx` if `grep -rn LandingContainer src` then finds nothing.

- [ ] **Step 6: Verify.** Run `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: all pass.

- [ ] **Step 7: Screens.** Run `SCREENS_BASE_URL=http://localhost:5199 pnpm exec tsx scripts/screens.ts /`.
  - Expected, at 390 and 1280 in both themes: no `small target`, no `overflow` and no `console error`.
  - In `root-390-light.png`, the header is one row: the logo, the switch and Menu (the tag shows from `sm`).

- [ ] **Step 8: Run the accessibility probe** from Task 1, Step 9, adding `console.log(await p.getByRole('link', { name: 'Confidential Lending' }).count())`. Expected: the same three lines, then `1`.

- [ ] **Step 9: Commit.**

  ```bash
  git add -A web/src/pages/Landing
  git commit -m "web: the landing's header and footer, naming the network the app runs on"
  ```

---

### Task 3: The final pass

**Files:**
- **Modify:**
  - `web/src/components/modals/private/CreatePrivateOfferModal.tsx` and `ClaimPrincipalModal.tsx` (titles);
  - `web/src/areas/NetworkNote.tsx` (the link's target);
  - `web/scripts/demo/demo.spec.ts`, line 397;
  - any other file that a `screens.ts` line below points at.

**Interfaces:**
- **Consumes:** every route as it stands after Task 2.
- **Produces:** nothing new.

- [ ] **Step 1: Dialog titles (5.6).**
  - In `CreatePrivateOfferModal`, `title` becomes `'Lock collateral and send'`, the same as its `label` and `eyebrow`.
  - In `ClaimPrincipalModal`, `title={label}`, the dialog's "Receive <amount>".
  - Read `UiModal.tsx` to see whether the dialog is named by its title (`aria-labelledby`).
    - If it is, `demo.spec.ts:397` becomes `await expect(borrower.getByRole('dialog', { name: 'Lock collateral and send' })).toBeVisible()`.
    - If not, it becomes `toContainText('Lock collateral and send')`.
  - Run `grep -n "title=" src/components/modals/private/*.tsx src/areas/lend/RemoveFromDirectoryDialog.tsx`. Expected: every title is an action name of 5.6, the label variable, or "Messages".

- [ ] **Step 2: The demo's selectors.** List every string `scripts/demo/demo.spec.ts` finds the UI by (`name:`, `getByText`, `getByLabel`, `toContainText`, `hasText`), and find each in `src` as the screen shows it.
  - Expected: each is found; or it is a dynamic label whose fixed part is found; or it is a value the demo itself enters.
  - Fix any that is stale in `demo.spec.ts`, not in the app.
  - The demo cannot run here, so list in the report every string checked only by reading.

- [ ] **Step 3: Network note.** "Get test assets" in `NetworkNote` gets `min-h-11` with `inline-flex items-center`, so the link is a 44 px target. It was flagged at 95 × 16 on `/lend` and `/borrow`.

- [ ] **Step 4: Screens over every page.** Run:

  ```bash
  SCREENS_BASE_URL=http://localhost:5199 pnpm exec tsx scripts/screens.ts / /lend /borrow /dev/components \
    /dev/lend/proposals /dev/lend/review /dev/lend/loans /dev/lend/profile \
    /dev/borrow/lenders /dev/borrow/propose /dev/borrow/propose-key /dev/borrow/loans /dev/borrow/repay
  ```

  - Expected: no `small target` and no `overflow`.
  - The only `console error` allowed is a failed request to the indexer (`/api/…`, which is not running). Any other is a finding.
  - `/lend` and `/borrow` show the wallet gate's connect panel under their bars.

- [ ] **Step 5: Fix what Step 4 lists.**
  - `/dev/components` overflowed by about 150 px at 390 in plan 4's runs. Spec 7 says "wide tables scroll inside their box", so find the component that overflows and make it scroll inside its box (`overflow-x-auto` on its wrapper), or wrap, rather than widening the page.
  - Fix each other flag in the component it names.
  - Re-run Step 4. Expected: clean, apart from the indexer requests.

- [ ] **Step 6: Copy (5.5).** Run `grep -rniE "anonymous|unlinkab|nobody knows|invisible|untraceable" src --include='*.ts' --include='*.tsx' | grep -v '\.test\.'`. Expected: no output, or only code comments; quote any comment in the report.

- [ ] **Step 7: Verify.** Run `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: all pass.

- [ ] **Step 8: Commit.**

  ```bash
  git add -A web/src web/scripts/demo/demo.spec.ts
  git commit -m "web: the final pass, dialog titles that name their actions and pages that fit their targets"
  ```

---

### Task 4: The guide and its screenshots

**Files:**
- **Create:**
  - `web/scripts/docs-shots.ts`;
  - `docs/static/img/guide/*.png` (nine files).
- **Modify:**
  - `web/package.json` (`"docs:shots": "tsx scripts/docs-shots.ts"`);
  - `docs/docs/private-loans/guide.md`;
  - `docs/README.md` (line 7).

**Interfaces:**
- **Consumes:**
  - the dev fixtures and the landing as Tasks 1 to 3 leave them;
  - `scripts/screens.ts`'s theme setup (`localStorage['confidential-lending:theme']`).
- **Produces:** the images at `/img/guide/<name>.png` in the docs site.

- [ ] **Step 1: Write `docs-shots.ts`.**
  - Base it on `screens.ts`, with the same `SCREENS_BASE_URL`, `chromium` and theme init script.
  - It takes one shot per entry, at `viewport: { width: 1280, height: 900 }` in the light theme, after `waitUntil: 'networkidle'`, with `fullPage: false`.
  - It writes into `path.resolve(import.meta.dirname, '../../docs/static/img/guide')`, creating the directory.
  - The entries:

  ```ts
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
  ```

- [ ] **Step 2: Run** `SCREENS_BASE_URL=http://localhost:5199 pnpm docs:shots`, then `ls -l ../docs/static/img/guide`. Expected: nine PNGs, each 1280 × 900. Look at each one: it shows its screen with no error panel.

- [ ] **Step 3: Rewrite the guide where the app changed.** Every label in bold must be one the app shows: copy it from the component, not from this list. The sections and what each now says:
  - **Two areas.**
    - The landing page at `/` opens both: **Borrow** and **Open the lender console**, in the hero and under **If you borrow** / **If you lend**.
    - The console has a top bar with the tabs **Proposals**, **Loan book** and **Profile**. This replaces "sidebar".
    - The borrower app has a top bar with the steps as tabs on desktop (**Choose a lender**, **Propose**, **My loans**). On a phone it has a compact bar with **My loans** or **New loan**, and "Step n of 3" over each title.
  - **Borrow**, steps 2 to 4.
    - **Path 1: Choose a lender.** The directory shows lenders as cards, with name, short key, when published, the four terms and **Borrow from <name>**. Propose then asks you to paste the key your lender gave you into the key check. Describe its states in the app's own words, from `src/privateLending/keyCheck.ts` and `src/components/KeyCheck.tsx`: a key that matches, a different key, one that isn't valid, your own key, and an empty field, which sends to the directory's key only once **Send to the directory's key anyway** is ticked.
    - **Path 2: "Have a key from your lender?".** Paste the key and select **Continue**, or open a lender's link (`/borrow/lk1…`). No check is needed, because the key came from the lender. Without published terms, only the app's limits apply: say which, from `proposalForm.ts`, and that the lender's console marks the proposal accordingly.
    - **The fields** are **You borrow**, **For**, **You lock** and **At APR**, each with its hint. Quote the summary sentence's start, "You repay … by …". Name **What everyone else sees**, and the message field **Private message to <name> (optional)**.
    - **Sending:** **Lock collateral and send** (the dialog has the same title).
  - **Borrow**, steps 5 and 6, and cancelling.
    - Receive is **Receive <amount>**.
    - Repay is a page of its own (below).
    - Cancelling is **Cancel and take collateral back**.
    - **My loans** shows cards: waiting, accepted (with the due date counted from creation), active (with what is still owed, a bar of what is repaid, and **Collateral released** / **Still locked**), and repaid or liquidated (one line). Each card shows the lender's short key. On desktop, totals sit above the cards.
  - **Repay.**
    - **Repay** opens its own page at `/borrow/loans/<offer>/repay`.
    - **This loan so far** sits beside **Your payment**, with **You pay now** starting at what you owe and **All I owe**. A pill says whether the amount **is an installment** or **repays the loan in full**, and the effect figures are shown for the amount typed.
    - The button names the action: **Pay <amount>** or **Repay <amount>**.
    - Keep the paragraphs on installments and on what the app reads from the chain. Fix their labels.
  - **Lend.** Check each label against the console as plan 3 left it: **Review** opens the proposal's own page, and **Accept and lend**. Change only what differs.
  - **Private messages.** The field's label is **Private message to <name> (optional)** on Propose, and as each dialog or page labels it elsewhere.
  - **Broadcast recovery.** A saved payment opens on Repay with **Broadcast again** and **Discard**. My loans' card links to it.
  - **Screenshots.** Insert one image after the first paragraph of the section it shows, as `![<what the screen shows, in a sentence>](/img/guide/<file>.png)`. Use the landing, Choose a lender, Propose, My loans, Repay, Proposals, Review, Loan book and Profile, nine in all. The fixtures' assets and lenders are made up and differ from testnet's tL-BTC and TEST, so say once, before the first, that the screens show example loans.
  - **`docs/README.md`**, line 7: the guide covers "wallets, the two areas, borrowing, lending, and troubleshooting", not "dashboard".

- [ ] **Step 4: Run the label check** (Review Focus 5). It matches each bold label as a whole string in `src`, in quotes or between tags:

  ```bash
  grep -o '\*\*[^*]*\*\*' ../docs/docs/private-loans/guide.md | sort -u | sed 's/\*\*//g' | while read -r l; do
    case "$l" in *'<'*) echo "dynamic: $l"; continue;; esac
    grep -rqF -e "'$l'" -e "\"$l\"" -e ">$l<" -e "\`$l\`" src || echo "missing: $l"
  done
  ```

  - Expected: no `missing:` line, apart from bold words that are not UI text, such as a state like **pending**.
  - The grep is a floor, not the check. For every bold label, `missing:`, `dynamic:` or found, open the component that shows it and confirm the guide's sentence matches what the screen does. List each label with its `file:line` in the report.

- [ ] **Step 5: Build the docs.** Run `pnpm --dir ../docs build`. Expected: success. The config throws on a broken link or image (`onBrokenLinks: 'throw'`).

- [ ] **Step 6: Commit.**

  ```bash
  git add web/scripts/docs-shots.ts web/package.json docs/static/img/guide docs/docs/private-loans/guide.md docs/README.md
  git commit -m "docs: the guide follows the redesigned app, with its screens"
  ```

---

## Left for the owner's stack

Spec 8 tests on the owner's stack, which does not run here. After this plan, these remain:
- the demo (`scripts/demo/demo.spec.ts`) run end to end, against regtest or testnet;
- spec 8's flows in the real app with a wallet: publish terms; propose by each path; accept; receive; repay in installments and in full; claim; liquidate; cancel;
- every screen at 390 and 1280 px in both themes with real data, beside the fixtures' screens this plan checks;
- the guide's screenshots retaken from the real app, if the owner wants them (`pnpm docs:shots` with `SCREENS_BASE_URL` and real paths).
