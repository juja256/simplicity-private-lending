# The lender console: implementation plan (plan 3 of 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the lender console to the canvas: a top bar instead of the sidebar, Proposals, a new Review page that replaces the accept dialog, the Loan book with filters, Profile and terms, and the lender's dialogs as bottom drawers on phones.

**Architecture:**
- **Containers and views.** Each page splits in two:
  - a container (`…Page.tsx`) that reads the hooks;
  - a view (`…View.tsx`) that takes display props only: strings, numbers and `ReactNode` slots, never an `OpenedOfferItem` or the wasm.
  - Pure functions in `.ts` files turn items into view props. They hold every rule, and each has a test.
- **Fixture routes.** `/dev/lend/:screen` renders the views with the canvas's figures, in development builds only. The indexer is not running here, so every task checks its screens there with `scripts/screens.ts`.
- **The transaction machine, lifted out.** The run, retry, unsent and discard machine of `PrivateTxShell`, and the execute sequence of `PrivateOfferActionShell`, move into hooks. The dialogs keep working as thin wrappers over them. A new `PrivateTxPanel` runs the same machine and stepper inside a page; plan 4's Repay page uses it too.

**Tech stack:** React 19, React Router 7 (`useBlocker`, `useSearchParams`), HeroUI v3 (Modal, Drawer, Checkbox), Tailwind v4, TanStack Query, vitest (node, no DOM), Playwright Chromium through `scripts/screens.ts`.

**Spec:** `docs/superpowers/specs/2026-12-02-confidential-lending-redesign-design.md`:
- **6.2**, all of it;
- **6.4** and **6.5**, for the lender's dialogs and states;
- **5.2**, **5.5** and **5.6**, as the console uses them;
- **section 7**.

Plans 1 (`lk1` keys) and 2 (the Frosted system) are done on this branch. The canvas is the Claude Design artifact the spec names, in its pages `Lend-Proposals`, `Lend-Review`, `Lend-LoanBook` and `Lend-Profile`.

## Global Constraints

**Spec, canvas and wording**
- **Precedence.** The spec beats the canvas. Where the spec names no label, the canvas's wording wins over today's, because Approach A reworks every screen to the canvas. So:
  - "Within" replaces "Within your terms";
  - "Name in the directory" replaces "Display name";
  - "Lowest APR" replaces "Least APR";
  - "Private reply (optional)" replaces "Private message (optional)" on Review;
  - "Profile and terms" replaces "Profile".
- **Today's text stays** where the spec says a behaviour is kept. Accepting outside the terms keeps "This proposal is outside your terms:" and "Accept outside my terms".
- **One name per action (5.6).** A name is the same on the button, in the confirmation and in the result:
  - Accept and lend;
  - Claim <amount>;
  - Claim repayment;
  - Liquidate;
  - Sign and publish;
  - Remove from directory;
  - Copy key;
  - Copy link to propose to you.
- **Copy** claims only what 5.5 allows. "Only you and each borrower can read a proposal" is allowed. Nothing may say "anonymous", "invisible" or "nobody knows".
- **Targets are at least 44 px** (section 7), never the canvas's 40 px tabs. Text is at least 4.5:1.

**Colour and type**
- Plan 2's rules stand. Colour comes from tokens, with no hex and no `dark:`. `src/styles/fixedColours.test.ts` enforces it.
- Fonts come through `font-display`, `font-sans` and `font-mono`.
- Page titles are `text-title-phone sm:text-title font-display font-bold`.
- Panels are `bg-surface rounded-3xl`, and the page ground is `bg-background`.
- The one shadow (`shadow-panel`) goes on Review's Accept panel.

**Behaviour that must not change**
- **The lending rules stay as they are.** The rules in `src/privateLending` keep their behaviour, apart from two additions:
  - `OfferActions` gains `labelOf` and `dangerVariant` (Task 5);
  - the pending-transactions context gains `privateTxsLoaded` (Task 3).
- **Before every action:** each action still syncs the wallet, re-reads the candidate, requires its UTXO unspent and loads the offer through the gate.
- **A saved, unsent transaction** is only ever broadcast again, never rebuilt.

**Selectors**
- `scripts/demo/demo.spec.ts` is type-checked by `tsc -b` through `tsconfig.node.json`'s `scripts/**/*.ts`, but no one can run it here.
- Each task updates the demo for its own renames, listed in the table below. The owner runs it afterwards.
- The lender nav keeps `aria-label='Lender console'`.

| Task | In the demo today | Becomes |
|---|---|---|
| 1 | `sidebar = getByRole('complementary')…` and the sidebar geometry at 1280 and 900 px | `topBar = lender.getByRole('banner')`. At 1280 and 900 px the bar sits above `main`, and `expectNoHorizontalScroll` holds |
| 1 | `lenderNav('Profile')` | unchanged: a substring of "Profile and terms" |
| 3 | `tableRow(…).getByRole('button', { name: 'Review' })`, then `getByRole('dialog')` | `getByRole('link', { name: 'Review' })`, then the region named "Accept" (`getByRole('region', { name: 'Accept' })`) |
| 3 | `'The proposal is within your published terms.'` | the pill "Within all four" |
| 3 | `'Private message (optional)'` on accept | `'Private reply (optional)'` |
| 3 | `confirmTransaction(page, label)` looks in the dialog | `confirmTransaction(scope: Locator, label)`. Callers pass `page.getByRole('dialog')`, or Review's region. "Done" on Review returns to Proposals |
| 4 | `tableRow('Within your terms')` | `tableRow(/^Within$/)`, through the badge's exact text |
| 4 | heading `'Proposals'` | `/proposals? waits? for you/i` |
| 5 | cell `^${lent}\s*repays ` | `^${lent}\s*repay ` |
| 5 | button `'Claim'` (exact), confirm `'Claim installments'` | `` `Claim ${principalText(half)}` `` in both |
| 5 | confirm `'Liquidate and claim collateral'` | `'Liquidate'` |
| 6 | textbox `'Display name'` | `'Name in the directory'` |
| 6 | `TERMS` label `'Least APR'` | `'Lowest APR'` |
| 6 | `getByText(`as ${LENDER_NAME}`)` | the name field holds `LENDER_NAME`, and the text "Published" shows |
| 6 | heading `'Profile'` | `'Profile and terms'` |

**Where it runs**
- Claude Code on the owner's machine, on branch `v2/redesign`, from `web/`:
  - `pnpm exec vitest run <files>` (all: `pnpm test`);
  - `pnpm exec tsc -b`;
  - `pnpm exec eslint <files>` and `pnpm exec prettier --write <files>`;
  - `VITE_DEBUG_MNEMONIC= pnpm build`.
- **Dev server.** If port 5173 is taken, run `pnpm dev --port 5199 --strictPort` with `SCREENS_BASE_URL=http://localhost:5199`. Never stop a process you did not start.
- **No stack.** The indexer and Docker are not running, and must not be started. `/lend/*` shows its connect prompt or an error, so screens are checked on `/dev/lend/*`.

**Commits**
- One commit per task on `v2/redesign`, with a message of the form `web: …`.
- Never commit `Bob.seed`, `crates/contracts/tests/lending_security_audit.rs` or `docs/security/2026-11-02-public-lending-expired-offer.md`.
- Never read `web/.env.local`. Never push.

**Review**
- **Task 3 is flagged important.** It moves money on a page instead of in a dialog, and gets its own review before Task 4.
- The other tasks are reviewed once, at the end.

**The owner's check, after this plan.** On their stack, at 390 and 1280 px in both themes, the owner runs:
- publish;
- accept within and outside the terms;
- claim an installment;
- claim repayment;
- liquidate;
- messages;
- remove from directory;
- then `pnpm demo:testnet`.

## Review Focus

1. **Review opened cold.** This means a reload, a shared link, or Back after accepting, while:
   - the scan loads or fails;
   - the offer is not addressed to this wallet, or is no longer pending;
   - its term has passed, or the tip is unknown;
   - this browser's saved transactions have not loaded yet.

   Expected: a fresh "Accept and lend" never shows beside a saved acceptance, and the page says what happened. Tested in Task 3 (`reviewEntry`).
2. **Leaving Review while the acceptance is being signed or broadcast.** In-app navigation waits, with a note saying why. A reload leaves the saved record, which the row and the page then offer to broadcast again. Tested in Task 3 (`reviewEntry` with unsent and processing records); the blocker is checked in the browser.
3. **A lender with no published terms, or terms that do not verify.**
   - Proposals shows a notice linking to Profile and terms instead of the terms bar.
   - Its badges read "No terms published" or "Your terms do not verify".
   - Review lists no per-term rows and asks for the tick.

   Tested in Tasks 3 (`termRows`) and 4 (`termsBadges`).
4. **Claims whose amount is partly unknown, or an unknown tip.** The button and the dialog both say `Claim <known amount>`, or "Claim" when no amount is known. While the tip is unknown, nothing is overdue or due. Tested in Task 5.
5. **A phone at 390 px.** The top bar wraps with no sideways scroll, and tables scroll inside their box. A dialog opens as a bottom drawer and stays one if the phone rotates mid-signing. Tested by `screens.ts`'s overflow check (Task 1 on) and Task 7's `dialogKind`.

---

### Task 1: The console's top bar and the fixture routes

**Files:**
- Create: `web/src/areas/lend/consoleTabs.ts`, `web/src/areas/lend/consoleTabs.test.ts`, `web/src/areas/lend/LenderTopBar.tsx`, `web/src/areas/lend/WalletSummary.tsx`, `web/src/pages/Components/lender/fixtures.ts`, `web/src/pages/Components/lender/LenderFixturePage.tsx`
- Modify: `web/src/areas/lend/LenderLayout.tsx`, `web/src/App.tsx` (dev route), `web/scripts/screens.ts` (CONTROLS), `web/scripts/demo/demo.spec.ts` (the table's Task 1 rows), `web/src/areas/WalletGate.tsx` (restyle only)

**Interfaces:**
- Produces:
  - `interface ConsoleTab { to: RoutePath; label: string; count?: number }`.
  - `consoleTabs(waiting: number | undefined): ConsoleTab[]`.
  - `LenderTopBar({ tabs, identity, wallet }: { tabs: ConsoleTab[]; identity?: { name?: string; keyText: string } | 'loading'; wallet: ReactNode })`.
  - The route `/dev/lend/:screen`, where `screen` is `proposals | review | loans | profile`. Each later task adds its screen's view to `LenderFixturePage`.

- [ ] **Step 1: Write the failing test** `consoleTabs.test.ts`:

```ts
it('names the three sections, Proposals with the count of proposals that wait', () => {
  expect(consoleTabs(3).map(({ to, label, count }) => [to, label, count])).toEqual([
    ['/lend/proposals', 'Proposals', 3],
    ['/lend/loans', 'Loan book', undefined],
    ['/lend/profile', 'Profile and terms', undefined],
  ])
})
it('shows no count while the scan has not answered, or when none wait', () => {
  expect(consoleTabs(undefined)[0].count).toBeUndefined()
  expect(consoleTabs(0)[0].count).toBeUndefined()
})
```

- [ ] **Step 2: Run it.** `pnpm exec vitest run src/areas/lend/consoleTabs.test.ts`. Expected: FAIL, since the module does not exist.

- [ ] **Step 3: Make `screens.ts` check links.** Add `a[href]` to CONTROLS, except a link inside a `p`: WCAG 2.5.8 exempts inline links.

  Then start the dev server and run `pnpm exec tsx scripts/screens.ts /lend/proposals`. Expected: `small target` lines for the sidebar's nav links (36 px). This is the RED for the bar's targets.

- [ ] **Step 4: Implement `consoleTabs` and the bar.**
  - **`consoleTabs`** lives in `consoleTabs.ts`.
  - **`LenderTopBar`** is a `<header>` (`bg-surface`), with content at `max-w-[1240px] mx-auto`. On the left:
    - `<Logo />` with "Lender console" (display font, 18 px), linking to `/`;
    - `<nav aria-label='Lender console'>`: a pill group on `bg-background`. Each tab is a `NavLink` at `min-h-11`; the active one is `bg-surface font-semibold`. A count is a private-colour badge with `<span className='sr-only'> waiting</span>`.
  - **On the right:**
    - the identity: the name, then `<LendingKey keyText form='short' />` (a skeleton while `'loading'`);
    - the `wallet` slot;
    - `<ThemeSwitch />`.
  - **Wrapping.** The bar wraps. Below `sm` the nav takes its own full-width row, with tabs `flex-1` whose text may wrap.
  - **`WalletSummary`** is the container for the slot. It shows the confirmed principal balance (`font-semibold`) with the collateral balance muted under it, then `<WalletButton showSigner />`, whose trigger names the signer. It renders nothing before the wallet is ready, as `WalletBalances` does.
  - **`LenderLayout`.** The container renders on `bg-background`:
    - **the bar.** Its `waiting` is `bookSummary(opened, tip).waiting` once `usePrivateOffers().data` exists, otherwise undefined.
    - **`<main className='mx-auto w-full max-w-[1240px] px-4 py-7 sm:px-8 sm:py-9'>`.**
    - **a footer** with the "Borrower side" link and `<NetworkNote />`, since the canvas's bar has no place for them.
    - **`<JadeUnlockModal />`** stays.
  - **`WalletGate`** is restyled to a `bg-surface rounded-3xl` panel. Its behaviour stays (a ruling below).
  - **`App.tsx`** adds `/dev/lend/:screen` beside `/dev/components`, dev-only, lazy, outside the console's `WalletGate`.
  - **`LenderFixturePage`** renders `LenderTopBar` with the fixture identity (Acme Capital, `lk1z62a34rmhv6twfwgp6d2cuzxq8crh0s9qphdteadp3357f22mznqxdwenk`) and a static wallet slot. Under it goes the screen's view, or "No fixture for this screen yet".

- [ ] **Step 5: Run the test and the screens.**
  - `pnpm exec vitest run src/areas/lend/consoleTabs.test.ts` → PASS.
  - `pnpm exec tsx scripts/screens.ts /dev/lend/proposals` → no `small target` and no `overflow` line at 390 or 1280, in either theme.
  - Read the 390 px screenshots. The bar wraps, and the three tabs share the row.

- [ ] **Step 6: Update the demo** (Task 1 rows), then run `pnpm exec tsc -b && pnpm exec eslint scripts src/areas src/pages && pnpm test`. Expected: clean, and the suite passes.

- [ ] **Step 7: Commit.** `web: the console's top bar, and dev fixtures of its screens`.

**Rulings carried by this task:**
- **The wallet gate stays.** 6.5's "each area opens" is met by the bar and the tabs. Without the wallet's key there is nothing to scan, so the page body asks to connect.
- **The tab count** is the same number as Proposals' title: `bookSummary(…).waiting`. That is pending proposals that can still be accepted, or all pending ones while the tip is unknown. The table still lists those whose term passed, each with its note.

---

### Task 2: The transaction machine, lifted out of the dialogs

No behaviour changes. Every dialog works as before, and the suite stays green.

**Files:**
- Create:
  - `web/src/components/tx/privateTxAction.ts` and `privateTxAction.test.ts`;
  - `web/src/components/tx/usePrivateTxAction.ts`;
  - `web/src/components/tx/UnsentNotice.tsx`;
  - `web/src/components/tx/PrivateTxPanel.tsx`;
  - `web/src/privateLending/hooks/useOfferExecute.ts`.
- Modify: `web/src/components/modals/private/PrivateTxShell.tsx` and `PrivateOfferActionShell.tsx`. Both become wrappers over the above.

**Interfaces:**
- Produces:
  - **`privateTxAction`.** `privateTxAction({ unsent, blockedNote, runStatus, retryStatus }: { unsent: { txid: string } | null; blockedNote: string | null; runStatus: MutationStatus; retryStatus: MutationStatus }): 'confirm' | 'broadcast-again' | 'none'`. `retryStatus` arrives already mapped: a `PrivateBroadcastError` is `'idle'`.
  - **The core props.** `interface PrivateTxCoreProps`: `PrivateTxShellProps` without `isOpen`, `onClose`, `onSuccess`, `title` and `chip`.
  - **`usePrivateTxAction`.** `usePrivateTxAction(core: PrivateTxCoreProps): { action: OfferAction | undefined; unsent: { txid: string; message: string | null } | null; blocked: boolean; discard: () => Promise<void>; discardError: string | null; reset: () => void; isPending: boolean }`.
  - **`useOfferExecute`.** `useOfferExecute<T>({ item, kind, requires, build, beforeBroadcast }): () => Promise<{ txid: string }>`. It runs exactly the sequence that `PrivateOfferActionShell.execute` runs today: sync, read the candidate again, find the UTXO, deps, load through the gate, build, and free in `finally`.
  - **`PrivateTxPanel`.** `PrivateTxPanel(props: PrivateTxCoreProps & { heading: ReactNode; onDone: () => void })` is the in-page form of the dialog:
    - **Idle:** `children`, then `notice` (or the `UnsentNotice`), then the action button at full width.
    - **While a transaction runs:** `TransactionStatusTitle` and `TransactionBody`, with the stepper, and then "Done" (`onDone`) once it settles.
    - **Navigation:** it blocks in-app navigation while `isPending`, with `useBlocker`, and says "Wait until the transaction is signed and broadcast; it is saved in this browser." Reloads are not blocked.
  - **For plan 4:** the borrower's Repay page uses `useOfferExecute` and `PrivateTxPanel` as Review does.

- [ ] **Step 1: Write the failing test** `privateTxAction.test.ts`:

```ts
it('confirms a new transaction while nothing is saved unsent', () => {
  expect(privateTxAction({ unsent: null, blockedNote: null, runStatus: 'idle', retryStatus: 'idle' })).toBe('confirm')
})
it('offers only to broadcast a saved transaction again', () => {
  expect(privateTxAction({ unsent: { txid: 't' }, blockedNote: null, runStatus: 'error', retryStatus: 'idle' })).toBe('broadcast-again')
})
it('offers nothing for a saved transaction that can no longer be sent, unless a retry is under way', () => {
  const blocked = { unsent: { txid: 't' }, blockedNote: 'Its term has passed.', runStatus: 'idle' as const }
  expect(privateTxAction({ ...blocked, retryStatus: 'idle' })).toBe('none')
  expect(privateTxAction({ ...blocked, retryStatus: 'pending' })).toBe('broadcast-again')
})
```

- [ ] **Step 2: Run it.** `pnpm exec vitest run src/components/tx/privateTxAction.test.ts`. Expected: FAIL, since the module does not exist.

- [ ] **Step 3: Implement.**
  - **`privateTxAction`** carries the branch of `PrivateTxShell` that picks the action.
  - **`usePrivateTxAction`** carries its two mutations, `unsent`, `keepUnsent`, discard and `close`, unchanged.
  - **`PrivateTxShell`** becomes `usePrivateTxAction` plus `OfferActionShell`, with `UnsentNotice` in place of its inline notice.
  - **`PrivateOfferActionShell`** becomes `useOfferExecute` plus `PrivateTxShell`.
  - **First read** `RepayPrivateOfferModal` and `CreatePrivateOfferModal`. They pass `execute`, `build` and `beforeBroadcast`; the hooks must take exactly what they pass.

- [ ] **Step 4: Run.** `pnpm exec vitest run src/components/tx/privateTxAction.test.ts && pnpm test && pnpm exec tsc -b && pnpm exec eslint src`. Expected: PASS, and clean.

- [ ] **Step 5: Commit.** `web: the private transaction machine as hooks, and a panel to run it in a page`.

---

### Task 3: The Review page (important)

**Files:**
- Create:
  - `web/src/areas/lend/amountFormat.ts` and `web/src/areas/lend/viewTypes.ts`;
  - `web/src/areas/lend/review/reviewEntry.ts` and `reviewEntry.test.ts`;
  - `web/src/areas/lend/review/reviewFacts.ts` and `reviewFacts.test.ts`;
  - `web/src/areas/lend/review/termRows.ts` and `termRows.test.ts`;
  - `web/src/areas/lend/review/ReviewView.tsx`;
  - `web/src/areas/lend/review/AcceptPanel.tsx`;
  - `web/src/areas/lend/review/ReviewPage.tsx`.
- Modify:
  - `web/src/constants/routes.ts`;
  - `web/src/App.tsx`;
  - `web/src/providers/pendingTransactions/` (`privateTxsLoaded`);
  - `web/src/components/MessageField.tsx` (a `label` prop);
  - `web/src/areas/lend/ProposalsPage.tsx`: Review becomes a link, and its modal goes;
  - `web/src/pages/Components/lender/*` (the `review` screen);
  - `web/scripts/demo/demo.spec.ts` (the Task 3 rows).
- Delete: `web/src/components/modals/private/AcceptPrivateOfferModal.tsx`.

**Interfaces:**
- Consumes (Task 2): `useOfferExecute` and `PrivateTxPanel`.
- Produces:
  - **The route.** `RoutePath.LendReview = '/lend/proposals/:offerTxid'` and `lendReviewPath(offerTxid: string): string`.
  - **Formats.** `interface AmountFormat { principal(units: bigint): string; collateral(units: bigint): string }` and `useAmountFormat(): AmountFormat`, wrapping `useFormatAmount`'s `formatPrincipalAmount` and `formatCollateralDisplay`.
  - **View types**, in `viewTypes.ts`: `interface PillView { tone: 'good' | 'neutral' | 'warning'; text: string }`, matching `StatusPill`'s tones, and `interface FigureView { label: string; value: string; title?: string }`.
  - **Pending transactions.** `usePendingTransactions().privateTxsLoaded: boolean`. It becomes true once the wallet's records have loaded, or failed to load, and is true while the store is disabled.
  - **`MessageField`.** It takes `label?: string`, defaulting to `'Private message (optional)'`. The borrower's dialogs are unchanged.
  - **Pure functions**, as in the steps: `reviewEntry`, `reviewTitle`, `reviewFacts`, `aboutDate` and `termRows`.

- [ ] **Step 1: Write the failing tests.**

  **`reviewEntry.test.ts`**. Build items with the `item()` helper of `bookSummary.test.ts`, moved into `web/src/areas/lend/testItems.ts` and shared from here on. The signature is `reviewEntry({ txid, offers, tipHeight, privateTxs, txsLoaded }): ReviewEntry`, where `offers` is `{ data?: PrivateOfferItem[]; isError: boolean }`.

  ```ts
  // ReviewEntry =
  //   | { kind: 'loading' }
  //   | { kind: 'failed' }
  //   | { kind: 'missing' }
  //   | { kind: 'not-pending'; status: OfferStatus }
  //   | { kind: 'open'; item: OpenedOfferItem; accept: AcceptState }
  // AcceptState =
  //   | { kind: 'ready' }
  //   | { kind: 'unsent'; record: PrivateTxRecord; sendable: boolean }
  //   | { kind: 'processing' }
  //   | { kind: 'waiting'; note: string }
  //   | { kind: 'closed'; note: string }
  it('waits for the scan, and says when it failed with nothing loaded', …)
  // { data: undefined, isError: false } → 'loading'; { data: undefined, isError: true } → 'failed'
  it('does not know an offer that is not among the opened ones addressed to this wallet', …)
  // an unknown txid → 'missing'; an item that did not open (result 'failed') → 'missing'
  it('says what happened to an offer that is no longer pending', …)
  // status 'active' → { kind: 'not-pending', status: 'active' }; 'cancelled' likewise
  it('offers a fresh acceptance only once this browser's records have loaded', …)
  // txsLoaded false → accept { kind: 'waiting', note: 'Checking this browser for a saved acceptance…' }
  it('offers to broadcast a saved acceptance again, never a fresh one', …)
  // a 'private_accept_offer' record with broadcastStatus 'built' → accept.kind 'unsent', sendable true
  it('offers only to discard a saved acceptance whose term passed', …)
  // the same record, the tip past canStillAccept → 'unsent', sendable false
  it('waits while this browser's acceptance confirms, even when the indexer still lists the offer pending', …)
  // a record with confirmationStatus 'processing' → accept { kind: 'processing' }
  it('waits for the tip, and closes once the term has passed', …)
  // tipHeight 0 → { kind: 'waiting', note: TIP_UNKNOWN_NOTE }; past canStillAccept → { kind: 'closed', note: TERM_PASSED_NOTE }
  ```

  **`reviewFacts.test.ts`**. The assets are `TEST` (3 decimals) and `tL-BTC` (8 decimals); `fmt` appends the symbol to `groupDecimalText(unitsToDecimal(…))`. The terms are principal `5_000_000n`, collateral `8_500_000n`, repayment `5_086_300n` and expiry `2_843_862`. The figures are `termBlocks: 129_600` and `aprBps: 700n`. Times are at noon UTC, so that the local date is the same in every time zone.

  ```ts
  it('titles the review with the principal and the term', () => {
    expect(reviewTitle(5_000_000n, 90 * BLOCKS_PER_DAY, fmt)).toBe('Lend 5,000 TEST for 90 days')
    expect(reviewTitle(5_000_000n, undefined, fmt)).toBe('Lend 5,000 TEST')
  })
  it('gives the six figures of the loan, in the canvas order', () => {
    expect(reviewFacts(terms, figures, tip, now, fmt).map(f => f.label)).toEqual(
      ['Principal', 'Collateral', 'Repayment', 'APR', 'Term', 'Expiry'])
    // Repayment note '86.3 TEST of interest'; Term note '129,600 blocks'; Expiry value 'block 2,843,862'
  })
  it('dates the expiry from the tip at a block a minute, and not at all while the tip is unknown', () => {
    expect(aboutDate(tip + 1440, tip, Date.UTC(2027, 0, 1, 12))).toBe('about 2 January 2027')
    expect(aboutDate(tip + 1440, 0, Date.UTC(2027, 0, 1, 12))).toBeUndefined()
  })
  ```

  **`termRows.test.ts`**. The pair has APR at least 600 bps, `'6200000'` per collateral, 30 to 180 days, and `'1000000'` to `'50000000'`. Its signature is `termRows(verdict, ownPair, proposal, pair, fmt)`, where `proposal` is `{ principal: bigint; perCollateral: string | null; aprBps: bigint | null; termBlocks: number }` and `pair` is the `TermsPair`.

  ```ts
  it('compares each of the four terms with the lender's own', () => {
    const { pill, rows } = termRows({ kind: 'within' }, ownPair, proposal, pair, fmt)
    expect(pill).toEqual({ tone: 'good', text: 'Within all four' })
    expect(rows.map(r => [r.label, r.yours, r.within])).toEqual([
      ['Principal', '1,000 to 50,000', true],
      ['Principal per tL-BTC', 'up to 6,200', true],
      ['APR', 'at least 6 %', true],
      ['Term', '30 to 180 days', true],
    ])
  })
  it('marks the terms a proposal breaks', () => {
    const outside = { kind: 'outside', breaches: ['AprBelowMinimum', 'TermBelowRange'], labels: [] } as const
    const { pill, rows } = termRows(outside, ownPair, proposal, pair, fmt)
    expect(pill).toEqual({ tone: 'warning', text: 'Outside 2 of 4' })
    expect(rows.filter(r => !r.within).map(r => r.label)).toEqual(['APR', 'Term'])
  })
  it('lists no rows when the lender has no terms, or they do not verify', () => {
    expect(termRows({ kind: 'unknown', reason: 'no-terms' }, undefined, proposal, pair, fmt))
      .toEqual({ pill: { tone: 'warning', text: 'No terms published' }, rows: [] })
    expect(termRows({ kind: 'unknown', reason: 'unverified' }, undefined, proposal, pair, fmt).pill.text)
      .toBe('Your terms do not verify')
  })
  ```

- [ ] **Step 2: Run them.** `pnpm exec vitest run src/areas/lend/review`. Expected: FAIL, since the modules do not exist.

- [ ] **Step 3: Implement the pure functions.**
  - **`reviewEntry`** composes `isOpenedOffer`, `offerTxState(privateTxs, txid, ['private_accept_offer'])`, `lenderSendable(tipHeight)` and `canStillAccept`.
  - **`termRows`** maps breaches to rows as follows:
    - Principal ← `PrincipalBelowRange` | `PrincipalAboveRange`;
    - Principal per collateral ← `CollateralBelowMinimum`;
    - APR ← `AprBelowMinimum`;
    - Term ← `TermBelowRange` | `TermAboveRange`.
  - **`termRows` for `UnsupportedPair`:** every row is outside, and the pill reads "A pair you do not lend".

- [ ] **Step 4: Run them.** `pnpm exec vitest run src/areas/lend/review` → PASS.

- [ ] **Step 5: Build the page.**
  - **The route** goes in `App.tsx` under `/lend`, inside `WalletGate`.
  - **`ReviewPage`** (container) reads `usePrivateOffers`, `useDirectory({ ownEntry: true })`, `useBlockHeight`, `usePendingTransactions`, the wasm query, and `useCreationHeights([txid])`. Its figures come from `proposalFigures(…)`, as `ProposalsPage` computes them. It renders one of these per `reviewEntry`:
    - **`loading`:** a skeleton of the page's two columns.
    - **`failed`:** `OffersLoadError` with Try again.
    - **`missing`:** "This proposal isn't among those addressed to you", with "All proposals".
    - **`not-pending`:** the status in words. When it is active: "You accepted this proposal. It's in your loan book", with a link.
    - **`open`:** `ReviewView`.
  - **`ReviewView`** (view, canvas `Lend-Review`). It has:
    - "All proposals" (a link, `min-h-11`);
    - the `h1` from `reviewTitle`;
    - "Received <formatBlockSpan> ago, created at block <n>". The creation block is esplora's; while it is unknown the line reads "creation not confirmed yet";
    - the StatusPill "Opened and verified with your key" (good, with a check icon).
  - **`ReviewView`'s left column:**
    - **The loan.** Six `Figure`s, with `PrivacyTag kind='private'` labelled "Only you and the borrower".
    - **Against your terms.** The `termRows` pill, with rows on `bg-surface-quiet rounded-2xl` showing value and "Yours: …", the row in warning text when outside.
    - **The borrower.** `LendingKey form='full'`, then the note "Borrowers don't publish a name. This key is everything the app knows about them; check it against your own records if you lend only to known clients." When the key has a directory entry, its name shows before the note, as "listed in the directory as <bdi>name</bdi>". Then "Message from the borrower" as a `section` with an `aria-labelledby` heading, if the proposal has one, and `MESSAGE_NOTE`.
  - **The right column** is the `accept` slot, in a `bg-surface rounded-3xl shadow-panel` aside. Columns follow the canvas's `flex-wrap`: 999 1 560 px and 1 1 340 px.
  - **`AcceptPanel`** (container) is a `section` labelled by its `h2` "Accept", holding `PrivateTxPanel`:
    - **Rows:** You lend, You have (the confirmed principal balance), and Due by (block n).
    - **The outside-terms check.** When the verdict is not `within`, the existing notice and "Accept outside my terms" checkbox from the deleted modal appear.
    - **"Waiting for the check against your terms".** This shows while the verdict is undefined.
    - **The low-balance notice.**
    - **`MessageField channel='signed' label='Private reply (optional)'`.**
    - **The action** is "Accept and lend". It is disabled until the entry's `accept.kind` is `ready`, the verdict is known, and the tick is given if needed; and while the balance is short or the message is refused.
    - **The signer note:** "You'll see the transaction and sign it on your Jade." for Jade, and "The app signs it with the seed phrase you connected." for a seed.
    - **The public note.** A `PrivacyTag kind='public'` with "That a private loan was accepted, at the block it confirms in. Not the amounts, the assets, the rate or your reply."
    - **`unsent` and `processing`** come from `accept`: `unsentTx`, `unsentBlockedNote` when `!sendable`, or the note "Your transaction waits for its confirmation."
    - **The build and `checkTerm`** are the deleted modal's, unchanged.
    - **After the transaction:** `onDone` navigates to Proposals.
  - **The page is keyed by `offerTxid`**, so a tick never carries over to another proposal.
  - **In `ProposalsPage`,** the row's Review and "Broadcast again" become `Link`s to `lendReviewPath(txid)`, styled as buttons (`buttonVariants`). Discard stays a button.
  - **The fixture's `review` screen** uses the canvas's figures, with a static accept slot.

- [ ] **Step 6: Check.**
  - `pnpm exec tsx scripts/screens.ts /dev/lend/review` → no `small target` and no `overflow`. Read the 390 and 1280 shots in both themes: at 390 px the columns stack.
  - Then `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: PASS, and clean.

- [ ] **Step 7: Update the demo** (the Task 3 rows), then run `pnpm exec tsc -b`. Expected: clean.

- [ ] **Step 8: Commit.** `web: the lender reviews a proposal on its own page, and accepts it there`.

**Rulings carried by this task:**
- **Navigation is blocked while the acceptance is signed or broadcast;** reloads are not. JavaScript does not cancel the run, and the saved record covers a reload, so the block only stops a second action starting beside the first.
- **The "Review" button no longer waits for the check.** The page waits for it instead, so a link always opens it.

---

### Task 4: Proposals

**Files:**
- Create:
  - `web/src/areas/lend/termsBadges.ts` and `termsBadges.test.ts`;
  - `web/src/areas/lend/bookFigures.ts` and `bookFigures.test.ts`;
  - `web/src/areas/lend/BookFigures.tsx`;
  - `web/src/areas/lend/proposalRows.ts` and `proposalRows.test.ts`;
  - `web/src/areas/lend/ProposalsView.tsx`;
  - `web/src/utils/timeAgo.ts` and `timeAgo.test.ts`.
- Modify: `web/src/areas/lend/ProposalsPage.tsx` (the container), `web/src/areas/lend/LedgerTable.tsx` (the restyle), the fixture's `proposals` screen, and the demo (Task 4 rows).
- Delete: `web/src/areas/lend/TermsBadge.tsx` and `web/src/areas/lend/SummaryStrip.tsx`.

**Interfaces:**
- Consumes: `AmountFormat`, `PillView`, `FigureView` and `lendReviewPath` (Task 3).
- Produces:
  - **The pure functions:**
    - `termsBadges(verdict: TermsVerdict | undefined, failed: boolean, pending: 'unconfirmed' | 'failed' | undefined): PillView[] | 'loading'`;
    - `bookFigures(summary: BookSummary, page: 'proposals' | 'loans', tipHeight: number, fmt: AmountFormat): FigureView[]`;
    - `proposalsHeading(waiting: number): string`;
    - `formatTimeAgo(thenMs: number, nowMs: number): string`.
  - **`BookFigures`.** `BookFigures({ figures }: { figures: FigureView[] })` is a row of `Figure layout='stat'` with `PrivacyTag kind='private'` labelled "Private to you". Task 5 reuses it.
  - **`LedgerTable`.** It keeps its props, restyled: a `bg-surface rounded-3xl` box, an optional `header` slot above the table (the terms bar), and the table `min-w-[1000px]` in `overflow-x-auto`. Its skeleton draws rows of the table's shape.

- [ ] **Step 1: Write the failing tests.**

```ts
// termsBadges.test.ts
it('says Within, or each broken term, or why it was not checked', () => {
  expect(termsBadges({ kind: 'within' }, false, undefined)).toEqual([{ tone: 'good', text: 'Within' }])
  expect(termsBadges({ kind: 'outside', breaches: ['AprBelowMinimum'], labels: ['APR below 6 %'] }, false, undefined))
    .toEqual([{ tone: 'warning', text: 'APR below 6 %' }])
  expect(termsBadges({ kind: 'unknown', reason: 'no-terms' }, false, undefined))
    .toEqual([{ tone: 'warning', text: 'No terms published' }])
  expect(termsBadges({ kind: 'unknown', reason: 'unverified' }, false, undefined))
    .toEqual([{ tone: 'warning', text: 'Your terms do not verify' }])
  expect(termsBadges(undefined, true, undefined)).toEqual([{ tone: 'neutral', text: 'Not checked' }])
  expect(termsBadges(undefined, false, 'unconfirmed')).toEqual([{ tone: 'neutral', text: 'Not confirmed yet' }])
  expect(termsBadges(undefined, false, undefined)).toBe('loading')
})
// bookFigures.test.ts
it('gives Proposals four figures and the loan book a fifth, ready to claim', () => {
  expect(bookFigures(summary, 'proposals', TIP, fmt).map(f => f.label)).toEqual(
    ['active loans', 'lent out', 'collateral held', 'due within 7 days, and overdue'])
  expect(bookFigures(summary, 'loans', TIP, fmt).map(f => f.label)).toEqual(
    ['active loans', 'lent out', 'collateral held', 'due within 7 days, and overdue', 'ready to claim'])
})
it('says "at most" for collateral not yet known, and a dash for due dates while the tip is unknown', …)
// collateralHeldExact false → value starts with 'at most '; tipHeight 0 → the due figure's value is '–'
// with title 'The chain tip is not known yet'; '2 and 1' otherwise
// proposalRows.test.ts
it('titles Proposals with the proposals that wait', () => {
  expect(proposalsHeading(0)).toBe('No proposals wait for you')
  expect(proposalsHeading(1)).toBe('1 proposal waits for you')
  expect(proposalsHeading(3)).toBe('3 proposals wait for you')
})
// timeAgo.test.ts
it('writes how long ago, in the words of the canvas', () => {
  const now = Date.UTC(2026, 11, 3, 12)
  expect(formatTimeAgo(now - 30_000, now)).toBe('just now')
  expect(formatTimeAgo(now - 10 * 60_000, now)).toBe('10 minutes ago')
  expect(formatTimeAgo(now - 3 * 3_600_000, now)).toBe('3 hours ago')
  expect(formatTimeAgo(now - 30 * 3_600_000, now)).toBe('yesterday')
  expect(formatTimeAgo(now - 5 * 86_400_000, now)).toBe('5 days ago')
  expect(formatTimeAgo(now - 40 * 86_400_000, now)).toBe('on 24 October 2026')
})
```

- [ ] **Step 2: Run them.** `pnpm exec vitest run src/areas/lend src/utils/timeAgo.test.ts`. Expected: FAIL for the new modules.

- [ ] **Step 3: Implement the functions,** then the view and the container.
  - **`formatTimeAgo`'s steps:**
    - under a minute: "just now";
    - under an hour: "N minutes ago" ("1 minute ago");
    - under a day: "N hours ago";
    - under two days: "yesterday";
    - under 30 days: "N days ago";
    - otherwise: "on D Month YYYY", local, `en-GB` long month.
  - **`proposalRows`** maps the container's inputs to the view's rows: the borrower, "received" (`formatBlockSpan(age)` ago, or `#height` while the tip is unknown), the amounts, per, APR, term, `termsBadges`, and the action. That action is a link to `lendReviewPath` (Review or Broadcast again), Discard, or none with its note. The order stays newest first.
  - **`ProposalsView`** (canvas `Lend-Proposals`) has:
    - the `h1` from `proposalsHeading` with `ScanNote`;
    - `BookFigures` with `bookFigures(…, 'proposals', …)`;
    - `LedgerTable`, whose `header` is the `TermsBar` titled "Your terms" with `published ${formatTimeAgo(…)}`;
    - the footer note "Only you and each borrower can read a proposal. Accepting asks you to check the terms and sign; nothing is accepted automatically.";
    - the "Not shown: …" note, kept.
  - **The table's columns** are Borrower (the short key, with "received" under it), Principal, Collateral, `Per ${collateral}`, APR, Term, Your terms, and a hidden-label Action.
  - **Without verified terms,** the header slot is a `Notice` instead of the terms bar: "You have no published terms, so proposals show as "No terms published". Publish them in Profile and terms." It links to the page. A failed load of the entry keeps today's alert with Try again.
  - **Empty:** "No proposals yet. Share your key or the link to propose to you." with a link to Profile and terms.
  - **The fixture's `proposals` screen** has the canvas's three rows and figures.

- [ ] **Step 4: Run them.** `pnpm exec vitest run src/areas/lend src/utils/timeAgo.test.ts` → PASS. `pnpm exec tsx scripts/screens.ts /dev/lend/proposals` → no `small target`, and no `overflow`: the table scrolls in its box at 390. Read the shots in both themes.

- [ ] **Step 5: Update the demo** (the Task 4 rows), then run `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: PASS, and clean.

- [ ] **Step 6: Commit.** `web: Proposals as the canvas draws them, with the book's figures and your terms`.

---

### Task 5: The loan book

**Files:**
- Create: `web/src/areas/lend/loanBook.ts`, `loanBook.test.ts` and `web/src/areas/lend/LoanBookView.tsx`.
- Modify:
  - `web/src/areas/lend/LoanBookPage.tsx` (the container);
  - `web/src/privateLending/offerView.ts` and `offerView.test.ts` (`labelOf` and `dangerVariant`);
  - `web/src/components/modals/private/ClaimInstallmentsModal.tsx` and `LiquidatePrivateOfferModal.tsx` (the words of 5.6);
  - the fixture's `loans` screen;
  - the demo (the Task 5 rows).

**Interfaces:**
- Consumes: `BookFigures` and `bookFigures(…, 'loans', …)` (Task 4), `PillView` (Task 3), and `LoanBookFigures` and `bookSummary` (existing).
- Produces:
  - **The filters.** `type LoanFilter = 'attention' | 'active' | 'closed' | 'all'`.
  - **The pure functions:**
    - `loanFilters(item: OpenedOfferItem, tipHeight: number, figures: LoanBookFigures | null): Set<Exclude<LoanFilter, 'all'>>`;
    - `loanUrgency(item, tipHeight, figures): number`, where lower is more urgent;
    - `loanStatus(item, tipHeight): PillView`;
    - `claimLabel(total: bigint, fmt: AmountFormat): string`;
    - `defaultLoanFilter(counts: Record<LoanFilter, number>): LoanFilter`.
  - **`OfferActions`** gains `labelOf?: (action: A, item: OpenedOfferItem) => string` and `dangerVariant?: 'danger' | 'danger-soft'`, which defaults to `'danger-soft'` for the borrower. `OfferActionButton['variant']` gains `'danger'`.

- [ ] **Step 1: Write the failing tests.**

```ts
// loanBook.test.ts — items from testItems.ts, figures as loanBookFigures gives them
it('puts overdue, due within 7 days and claimable loans in Needs attention', …)
// active, blocksLeft -10 → has 'attention' and 'active'; blocksLeft 3 days → 'attention';
// blocksLeft 30 days, claimable 0n and unknownClaimable 0 → no 'attention';
// claimable 0n with unknownClaimable 1 → 'attention'
it('counts a repaid loan as closed, and as needing attention until its repayment is claimed', …)
// status 'repaid' (unspent repayment) with claimable > 0n → 'closed' and 'attention'; 'claimed' → 'closed' only
// 'liquidated' → 'closed' only. Active and closed never overlap, so they add up to All.
it('neither dues nor overdues anything while the tip is unknown', …)
// tipHeight 0, blocksLeft -10 → no 'attention' unless claimable
it('sorts overdue first, then claimable, then due soonest', …)
it('words each status', () => {
  // overdue by 2 days → { tone: 'warning', text: 'Overdue by 2 days' }
  // due in 5 days → { tone: 'warning', text: 'Due in 5 days' }; in 61 days → { tone: 'neutral', text: 'Due in 61 days' }
  // repaid → 'Repaid'; claimed → 'Claimed'; liquidated → 'Liquidated' (neutral)
  // tip unknown → { tone: 'neutral', text: 'Due at block #<expiry>' }
})
it('names the claim by the amount it takes, or "Claim" when no amount is known', () => {
  expect(claimLabel(4_000_000n, fmt)).toBe('Claim 4,000 TEST')
  expect(claimLabel(0n, fmt)).toBe('Claim')
})
it('opens on Needs attention, or on All when nothing needs attention', () => {
  expect(defaultLoanFilter({ attention: 5, active: 12, closed: 2, all: 14 })).toBe('attention')
  expect(defaultLoanFilter({ attention: 0, active: 12, closed: 2, all: 14 })).toBe('all')
})
// offerView.test.ts
it('labels an action by its item, and draws the danger action in the variant asked for', …)
// labelOf: () => 'Claim 4 TEST' → button.label 'Claim 4 TEST'; dangerVariant 'danger' → liquidate's variant 'danger';
// without either, today's labels and 'danger-soft'
```

- [ ] **Step 2: Run them.** `pnpm exec vitest run src/areas/lend/loanBook.test.ts src/privateLending/offerView.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - **The amounts.** `claimLabel`'s total is `claimableInstallments(item.candidate, loan)` summed. That is the source `ClaimInstallmentsModal` claims, and the same as `LoanBookFigures.claimable`.
  - **The words of 5.6.** `ClaimInstallmentsModal` takes its `title`, `label` and `eyebrow` from `claimLabel`. `LiquidatePrivateOfferModal`'s `title`, `label` and `eyebrow` become "Liquidate".
  - **`LoanBookView`** (canvas `Lend-LoanBook`) has:
    - the `h1` "Loan book" with `ScanNote`;
    - `BookFigures`;
    - the filters, as a group of four `aria-pressed` buttons (`min-h-11`, the active one `bg-foreground text-background`), each with its count;
    - "Sorted by what's most urgent";
    - `LedgerTable`;
    - the canvas's footer note on collateral and liquidation.
  - **The filter** lives in the URL (`?show=attention|active|closed|all`), defaulting to `defaultLoanFilter`.
  - **The table's columns:**
    - **Borrower:** the short key.
    - **Lent:** with "repay <repayment>" under it.
    - **Repaid:** with "owes <x>", "at most <x> owed", "repaid in full" or "collateral taken" under it.
    - **Collateral:** what the loan still holds (`c_k`), with "<x> released", "none released", "computing…" or "left unknown" under it.
    - **Claimable:** today's `ClaimableText`.
    - **Status:** the `loanStatus` pill.
    - **Action** (hidden label).
  - **The action** is `offerActionState` with `labelOf: (action, item) => action === 'claimInstallments' ? claimLabel(…) : LENDER_ACTION_LABELS[action]` and `dangerVariant: 'danger'`. When the loan has messages, a quiet "Messages (n)" button sits beside it. A loan with neither shows a muted dash.
  - **Empty filter texts:**
    - Needs attention: "Nothing needs your attention.";
    - Active: "No active loans.";
    - Closed: "No closed loans yet.";
    - empty book: "No loans yet. A proposal you accept appears here once it confirms."
  - **The fixture's `loans` screen** has the canvas's five rows.

- [ ] **Step 4: Run them.** The tests → PASS. `pnpm exec tsx scripts/screens.ts /dev/lend/loans` → no `small target` and no `overflow`. Read the shots.

- [ ] **Step 5: Update the demo** (the Task 5 rows), then run `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: PASS, and clean.

- [ ] **Step 6: Commit.** `web: the loan book's filters, urgency and one name per action`.

---

### Task 6: Profile and terms, and the lender card

**Files:**
- Create:
  - `web/src/components/LenderCard.tsx`;
  - `web/src/areas/lend/ProfileView.tsx`;
  - `web/src/areas/lend/RemoveFromDirectoryDialog.tsx`;
  - `web/src/constants/routes.test.ts`.
- Modify:
  - `web/src/constants/routes.ts`;
  - `web/src/privateLending/lenderTerms.ts` and `lenderTerms.test.ts`;
  - `web/src/areas/lend/ProfilePage.tsx` (the container);
  - the fixture's `profile` screen;
  - the demo (the Task 6 rows).

**Interfaces:**
- Consumes: `formatTimeAgo` (Task 4), `LendingKey`, `PrivacyTag`, `CopyButton`, `UiModal`.
- Produces:
  - **`proposeLink(origin: string, keyText: string): string`** is `origin + borrowLenderPath(keyText)`.
  - **`pairTermRows(pair: PairTermsInput, principal: PairAsset, collateral: PairAsset): { label: string; value: string }[]`.** It lives in `lenderTerms.ts`, which stays import-pure.
  - **`LenderCard`** has the props `{ name: string; keyText: string; terms: PairTermsInput; pair: TermsPair; action?: ReactNode; headingLevel?: 2 | 3 }`. It shows the name (display font, 20 px), the short key, the four `pairTermRows`, and `action` under them. **Plan 4's Choose a lender uses it,** with "Borrow from <name>" as `action`.

- [ ] **Step 1: Write the failing tests.**

```ts
// routes.test.ts
it('links borrowers to propose to a lender's key', () => {
  expect(proposeLink('https://lend.example', 'lk1z62a3')).toBe('https://lend.example/borrow/lk1z62a3')
})
// lenderTerms.test.ts (the TEST / tL-BTC pair of describePairTerms' test)
it('gives a pair's terms as the lender card's rows', () => {
  expect(pairTermRows(pair, principal, collateral)).toEqual([
    { label: 'APR from', value: '6 %' },
    { label: 'Per tL-BTC up to', value: '6,200 TEST' },
    { label: 'Term', value: '30 to 180 days' },
    { label: 'Loan size', value: '1,000 to 50,000 TEST' },
  ])
})
```

- [ ] **Step 2: Run them.** `pnpm exec vitest run src/constants/routes.test.ts src/privateLending/lenderTerms.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** (canvas `Lend-Profile`).
  - **The page** opens with the `h1` "Profile and terms".
  - **The key panel** is `surface-night rounded-3xl`, holding:
    - the `h2` "Your lending key" with `PrivacyTag kind='public'`;
    - the full key in mono at 20 px, wrapping anywhere;
    - "Copy key" and "Copy link to propose to you", both `CopyButton`s that announce the copy. The link is `proposeLink(window.location.origin, keyText)`;
    - the canvas's note: "Borrowers send their proposals to this key. Give it to your clients through a channel they already trust; the app checks it against what they paste. It is not a payment address or a recovery phrase."
  - **Name and terms:**
    - **The heading row.** `PrivacyTag kind='public'` and `Published ${formatTimeAgo}` when there is a verified entry.
    - **The fields.** The field is labelled "Name in the directory", described as "Anyone can choose any name. Borrowers are told to check your key, not your name." The six term fields use the canvas's labels (Lowest APR, …) and units.
    - **Kept as they are:** the unverified and none notices and the kept-pairs note.
    - **The action.** "Sign and publish", with the canvas's note.
  - **Aside: How borrowers see you.** It shows the verified published entry, never the draft. Without one it says "Borrowers don't see you yet: sign and publish your name and terms."
  - **Aside: Directory.**
    - The copy is "Removing your entry hides you from the borrower app. Proposals and loans you already have stay as they are."
    - "Remove from directory" is a `danger` (warning outline) button.
    - It opens `RemoveFromDirectoryDialog`: `UiModal` with the same name on its confirm button, and "Keep listed".
  - **The fixture's `profile` screen** shows Acme Capital with the canvas's terms.

- [ ] **Step 4: Run them.** The tests → PASS. `pnpm exec tsx scripts/screens.ts /dev/lend/profile` → no `small target` and no `overflow`. Read the shots, in particular the night panel in both themes.

- [ ] **Step 5: Update the demo** (the Task 6 rows), then run `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: PASS, and clean.

- [ ] **Step 6: Commit.** `web: Profile and terms, with the lender card borrowers see`.

**Rulings carried by this task:**
- **"How borrowers see you"** shows what borrowers actually see, the verified published entry, not what the form holds.
- **Remove from directory becomes a dialog,** as 6.4 says. Until now it was an inline confirmation.

---

### Task 7: Dialogs as bottom drawers on phones, in the Frosted look

**Files:**
- Create: `web/src/components/ui/dialogKind.ts` and `dialogKind.test.ts`.
- Modify:
  - `web/src/components/ui/UiModal.tsx`;
  - `web/src/components/modals/OfferActionShell.tsx` (title in the display font, chips as `StatusPill`);
  - `web/src/components/DetailsPanel.tsx` (rows as on Review);
  - `web/src/components/modals/private/LoanMessagesModal.tsx`;
  - `web/src/pages/Components/ComponentsPage.tsx` (one dialog demo).

**Interfaces:**
- Produces: `type DialogKind = 'modal' | 'drawer'` and `dialogKind(previous: DialogKind | null, isOpen: boolean, isPhone: boolean): DialogKind | null`.
  - **`UiModal` keeps its props.** It opens as HeroUI's `Drawer` (`placement='bottom'`, with a handle and safe-area padding) when the viewport is below 640 px as it opens. It keeps that kind until it closes.
  - **`isDismissable={false}` holds in both kinds.** In a drawer it also stops drag-to-dismiss.
  - **For plan 4:** the borrower's Cancel and Receive dialogs get this with no change of their own.

- [ ] **Step 1: Write the failing test** `dialogKind.test.ts`:

```ts
it('picks the kind as the dialog opens, from the viewport then', () => {
  expect(dialogKind(null, true, true)).toBe('drawer')
  expect(dialogKind(null, true, false)).toBe('modal')
})
it('keeps the kind while open, so a rotation never unmounts a transaction', () => {
  expect(dialogKind('drawer', true, false)).toBe('drawer')
  expect(dialogKind('modal', true, true)).toBe('modal')
})
it('forgets the kind once closed', () => {
  expect(dialogKind('drawer', false, true)).toBeNull()
})
```

- [ ] **Step 2: Run it.** `pnpm exec vitest run src/components/ui/dialogKind.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** `UiModal` reads `window.matchMedia('(max-width: 639px)').matches` when `isOpen` becomes true, and keeps the kind in state through `dialogKind`. It renders `Modal` or `Drawer` with the same header, body and footer. Check in the browser that the drawer's dialog has `role='dialog'` and the title as its name, since the demo's 375 px borrower finds dialogs by role.

- [ ] **Step 4: Check.**
  - Add a dialog demo to `/dev/components`: an "Open a dialog" button whose dialog confirms with "Liquidate".
  - In a one-off Playwright script in the scratchpad, open `/dev/components` at 390 and 1280 px in both themes, click "Open a dialog", and take a screenshot. Expected: a bottom drawer at 390 px and a centred modal at 1280 px, each found by `getByRole('dialog', { name: … })`.
  - Then `pnpm test && pnpm exec tsc -b && pnpm exec eslint src`. Expected: PASS, and clean.

- [ ] **Step 5: Commit.** `web: dialogs open as bottom drawers on phones, in the Frosted look`.
