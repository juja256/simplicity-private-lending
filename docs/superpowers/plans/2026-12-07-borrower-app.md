# The borrower app: implementation plan (plan 4 of 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the borrower app to the canvas, on phones and desktops:
- a shell that is a top bar with the steps as tabs on desktop, and a compact bar with "Step n of 3" on phones;
- Choose a lender, with a paste field for a lender's key;
- Propose, with the key check (path 1) and proposals to a pasted key or a lender's link (path 2);
- My loans as cards;
- a new Repay page that replaces the repay dialog.

**Architecture:**
- **Containers and views, as in plan 3.**
  - A page splits into a container (`…Page.tsx`) that reads the hooks, and a view (`…View.tsx`) that takes display props and `ReactNode` slots only.
  - Pure `.ts` functions hold every rule, and each has a test.
- **Fixture routes.** `/dev/borrow/:screen` renders the views on the canvas's figures, in development only. The indexer is not running, so each task checks its screens there with `scripts/screens.ts`.
- **Reused from plan 3.**
  - Repay runs its transaction with `PrivateTxPanel` and `useOfferExecute`, the way Review's Accept panel does.
  - `privateTxsLoaded` keeps a fresh "Pay" away from a saved payment.

**Tech stack:** React 19, React Router 7 (`useBlocker`, `useSearchParams`), HeroUI v3, Tailwind v4, TanStack Query, vitest (node, no DOM, the real wasm), Playwright Chromium through `scripts/screens.ts`.

**Spec:** `docs/superpowers/specs/2026-12-02-confidential-lending-redesign-design.md`:
- **6.3**, all of it;
- **5.4**, the three ways to Propose;
- **6.4** and **6.5**, for the borrower's dialogs and states;
- **5.2**, **5.5** and **5.6**, as the borrower app uses them;
- **section 7**.

Plans 1 to 3 are done on this branch. The canvas is the Claude Design artifact the spec names, in its pages:
- `Borrow-Lenders`, `Borrow-Propose`, `Borrow-ProposeKey`, `Borrow-Loans` and `Borrow-Repay` (phone);
- `Borrow-D-Lenders`, `Borrow-D-Propose`, `Borrow-D-Loans` and `Borrow-D-Repay` (desktop).

## Global Constraints

**Spec, canvas and wording.** Plan 3's rules stand:
- the spec beats the canvas;
- where the spec names no label, the canvas's wording wins over today's;
- today's text stays where the spec keeps a behaviour.

So:
- **The form's fields** become "You borrow", "For", "You lock" and "At APR", replacing Principal, Term, Collateral and APR.
- **The field hints** read "1,000 to 50,000 TEST", "30 to 180 days", "At least 0.08064517 tL-BTC for this amount" and "At least 6 %", with no closing full stop.
- **The message fields** read "Private message to <name> (optional)", or "… to the lender (optional)" with no name.
- **Kept text:**
  - the errors of `proposalFormErrors` ("The lender's least APR is …");
  - "Installments are not refunded if the loan is liquidated: the lender keeps them and the collateral.";
  - the summary rows of the transaction stepper;
  - the byte counter's "N / M bytes".

**One name per action (5.6).** A name is the same on the button, in the confirmation and in the result:
- Lock collateral and send;
- Cancel and take collateral back;
- Receive <amount>;
- Repay <amount> (the full repayment) or Pay <amount> (an installment);
- Copy key.

**Copy** claims only what 5.5 allows. "Only you and <lender> can read …" is allowed. Nothing may say "anonymous", "invisible", "untraceable" or "nobody knows".

**Targets** are at least 44 px, and text is at least 4.5:1 (section 7).

**Colour and type** follow plan 2's rules:
- colour comes from tokens, with no hex and no `dark:` (`src/styles/fixedColours.test.ts` enforces it);
- fonts come through `font-display`, `font-sans` and `font-mono`;
- page titles are `text-title-phone sm:text-title font-display font-bold`;
- panels are `bg-surface rounded-3xl` on `bg-background`;
- `shadow-panel` goes on the right-hand panel of Propose and of Repay only.

**Breakpoints** (section 7):
- the phone shell runs below 1024 px (`lg`), the desktop top bar from 1024 px;
- content is at most 1200 px wide;
- two columns become one below about 900 px, with the canvas's `flex-wrap` columns, as Review does.

**Behaviour that must not change**
- **The lending rules** in `src/privateLending` keep their behaviour, apart from two additions:
  - `UNSENT_WITHOUT_TIP_NOTE` moves from `areas/lend/review/reviewEntry.ts` to `offerView.ts`, beside `TIP_UNKNOWN_NOTE`, so both areas import it from there (Task 4);
  - `borrowerActions(…).labels.cancel` becomes "Cancel and take collateral back" (Task 5).
- **Before every action** the app still:
  - syncs the wallet;
  - re-reads the candidate;
  - requires its UTXO unspent;
  - loads the offer through the gate.
- **A saved, unsent transaction** is only ever broadcast again, never rebuilt. An installment past its term can only be discarded.
- **The proposal's dialog stays.** `CreatePrivateOfferModal` still confirms and runs the creation, and still serves "Broadcast again" from My loans (ruling in Task 3).

**Where a proposal may go (5.4).** This is the rule the review of Task 3 checks first:
- The draft's `lender.pubkey` is always the key check's `sendTo` (path 1) or the route's key (path 2).
- It is never read from a directory entry on its own.
- Path 1 is marked by `?from=directory` on the route, and only Choose a lender's cards add it.
- A lender's link, "Propose to the key you pasted instead" and the paste field's Continue all open path 2, without the marker.

**Selectors**
- `scripts/demo/demo.spec.ts` runs the borrower at 375 px, so it sees the phone shell.
- It is type-checked by `tsc -b`, but no one can run it here.
- Each task updates it for its own renames, listed in the table below. The owner runs it afterwards.

| Task | In the demo today | Becomes |
|---|---|---|
| 1 | `borrowerSteps(name)`, links in the nav "Borrowing steps" | `borrowerLink(name)`: `borrower.getByRole('banner').getByRole('link', { name })`. In step 6, `'Choose a lender'` becomes `'New loan'` (it is clicked on My loans); `'My loans'` is unchanged |
| 1 | the banner's wallet button `/\.\.\./` | unchanged: below 1024 px the bar's wallet button shows the address, not the signer |
| 2 | `toHaveURL(new RegExp(`/borrow/${lenderKey}$`))` | `` new RegExp(`/borrow/${lenderKey}\\?from=directory$`) `` |
| 3 | textboxes `'Principal'`, `'Term'`, `'Collateral'` and `'APR'` | `'You borrow'`, `'For'`, `'You lock'` and `'At APR'` |
| 3 | hint `/^At least \S+ \S+ for this principal\.$/` | `/^At least \S+ \S+ for this amount$/` |
| 3 | nothing | before "Lock collateral and send" is enabled:<br>• `expect(send).toBeDisabled()`;<br>• fill the textbox `` `Paste the key ${LENDER_NAME} gave you` `` with `lendingKeys.lender`;<br>• expect the text `` `Matches ${LENDER_NAME}'s key in the directory.` `` |
| 3 | in the region `'Summary'`:<br>• `` `If you don't, ${LENDER_NAME} keeps your ${leastText}.` ``;<br>• `` `keeps your ${doubled} …` `` | `sentence` stays the region's first `p`, "You repay … by …". The region contains:<br>• `` `its share of your ${leastText}.` ``;<br>• `` `If you haven't repaid by then, ${LENDER_NAME} keeps what's left of it.` ``;<br>• with doubled collateral, `` `its share of your ${doubled} ${COLLATERAL.symbol}.` `` |
| 3 | `'Private message (optional)'` | `` `Private message to ${LENDER_NAME} (optional)` `` |
| 4 | `ownLoan.getByRole('button', { name: /^Repay / })` | `getByRole('link', { name: /^Repay / })` |
| 4 | `repayForm = borrower.getByRole('dialog')`, textbox `'Amount'` | `payment = borrower.getByRole('region', { name: 'Your payment' })`, textbox `'You pay now'`. The four figures are in `borrower.getByRole('region', { name: 'This loan so far' })` |
| 4 | `'Collateral released so far'` | `'Collateral released'`, in "This loan so far" |
| 4 | `confirmTransaction(borrower.getByRole('dialog'), …)` for both payments | `confirmTransaction(payment, …)`. "Done" returns to `/borrow/loans` |
| 5 | `ownLoan` filtered by `` `Collateral${leastText}` ``, `shortLoan` by `` `Collateral${SHORT_COLLATERAL}` `` | `` `against ${leastText}` `` and `` `against ${SHORT_COLLATERAL}` `` (every card's loan line) |
| 5 | `toContainText('Accepted')` | `'Ready to receive'` |
| 5 | `unread` `/Active, 0 of \S+ … repaid, due in /`, and `repaidOf(paid)` | `` `${amountText(paid, PRINCIPAL.decimals)} of ${principalText(repayment, 2)} repaid` ``, and the pill `/Due in /` |
| 5 | `'Your collateral came back to you.'` | `` `repaid in full. Your ${leastText} came back to you.` `` |
| 5 | `ownLoan`'s `detailRow('Released', …)` and `detailRow('Left', …)` | `detailRow('Collateral released', …)` and `detailRow('Still locked', …)` |
| 5 | `repay` `toHaveText(`Repay ${principalText(rest, 2)}`)` | unchanged: the card's link keeps the name `Repay <amount>`, which the demo parses |

**Where it runs.** As in plan 3:
- from `web/`: `pnpm exec vitest run <files>` (all: `pnpm test`), `pnpm exec tsc -b`, `pnpm exec eslint <files>`, `pnpm exec prettier --write <files>`, `VITE_DEBUG_MNEMONIC= pnpm build`;
- the dev server on `pnpm dev --port 5199 --strictPort` when 5173 is taken, with `SCREENS_BASE_URL=http://localhost:5199`. Never stop a process you did not start;
- no stack: the indexer and Docker are not running and must not be started, so screens are checked on `/dev/borrow/*`.

**Commits**
- One commit per task on `v2/redesign`, with a message of the form `web: …`.
- Never commit `Bob.seed`, `crates/contracts/tests/lending_security_audit.rs` or `docs/security/2026-11-02-public-lending-expired-offer.md`.
- Never read `web/.env.local`. Never push.

**Review**
- **Tasks 3 and 4 are flagged important.** Task 3 decides where a proposal's collateral goes; Task 4 moves money on a page instead of in a dialog. Each gets its own review before the next task.
- The other tasks are reviewed once, at the end.

**The owner's check, after this plan.** On their stack, at 390 and 1280 px in both themes, the owner runs:
- Choose a lender's paste field with a valid key, a wrong character and their own key;
- path 1 in each key-check state;
- path 2 with and without a directory entry, and from Profile's "Copy link to propose to you";
- cancel;
- receive;
- an installment and a full repayment on the Repay page, with a reload and Back during the run;
- messages;
- then `pnpm demo:testnet`.

## Review Focus

1. **How Propose is reached.**
   - A directory card's URL that is reloaded, copied or reached with Back stays path 1.
   - A lender's bare link is path 2.
   - A marked URL whose key is no longer a listed lender goes back to Choose a lender with a note, and never falls to path 2's unchecked send.
   - Tested in Task 3 (`proposeEntry`).
2. **A send to a key other than the one checked.**
   - Ticking "anyway" and then typing clears the tick.
   - A different valid key blocks sending.
   - The draft's key is `sendTo`.
   - Tested in Task 3 (`proposeSend`, and the existing `keyCheck` tests).
3. **Figures typed for a key with no published terms.**
   - A principal of 0, 3,651 days, collateral above 2^44 base units and interest above 655.35 % are each refused by their field.
   - A listed key's terms always apply.
   - Tested in Task 3 (the form rules).
4. **Repay opened cold.** This means a reload, a shared link, or Back after paying, while:
   - the scan loads or fails;
   - the loan's read fails;
   - this browser's records have not loaded;
   - a saved installment's term has passed;
   - a saved payment's loan was liquidated or repaid since;
   - a payment is confirming.

   Expected: a fresh "Pay" never shows beside a saved payment, and a saved payment can always be broadcast again or discarded. Tested in Task 4 (`repayEntry`).
5. **My loans while a loan is unread or the tip is unknown.** The totals never say a smaller debt as if it were the whole, and nothing is "due" without a tip. Tested in Task 5 (`loanTotals`, `loanCard`).

---

### Task 1: The borrower's shell and the fixture routes

**Files:**
- Create:
  - `web/src/areas/borrow/borrowerSteps.ts` and `borrowerSteps.test.ts`;
  - `web/src/areas/borrow/BorrowerTopBar.tsx` and `web/src/areas/borrow/BorrowerTitle.tsx`;
  - `web/src/pages/Components/borrower/fixtures.ts` and `BorrowerFixturePage.tsx`.
- Move, with `git mv`, updating every import:
  - `web/src/areas/lend/WalletSummary.tsx` → `web/src/areas/WalletSummary.tsx`;
  - `web/src/areas/lend/amountFormat.ts` → `web/src/areas/amountFormat.ts`;
  - `web/src/areas/lend/viewTypes.ts` → `web/src/areas/viewTypes.ts`.
- Modify:
  - `web/src/areas/borrow/BorrowerLayout.tsx`;
  - `web/src/App.tsx` (the dev route);
  - `web/src/constants/routes.ts`;
  - `web/scripts/demo/demo.spec.ts` (the Task 1 rows).

**Interfaces:**
- Produces:
  - **Routes.** `RoutePath.BorrowRepay = '/borrow/loans/:offerTxid/repay'` and `borrowRepayPath(offerTxid: string): string`, both used from Task 4.
  - **Steps.** `type BorrowerStep = 0 | 1 | 2` and `borrowerStep(pathname: string): BorrowerStep`.
  - **Tabs.** `interface BorrowerTab { label: string; to: string | null; current: boolean }` and `borrowerTabs(step: BorrowerStep, paths?: BorrowerPaths): BorrowerTab[]`.
  - **The phone link.** `phoneSwitch(step: BorrowerStep, paths?: BorrowerPaths): { label: string; to: string }`.
  - **Paths.** `BorrowerPaths` is `{ choose: string; loans: string }`, defaulting to `RoutePath.Borrow` and `RoutePath.BorrowLoans`. The fixtures pass dev paths.
  - **`BorrowerTopBar`** takes:
    - `tabs: BorrowerTab[]`;
    - `switchLink: { label: string; to: string }`;
    - `wallet: ReactNode` (desktop) and `compactWallet: ReactNode` (phone).
  - **`BorrowerTitle`** takes `{ step: BorrowerStep; children: ReactNode; aside?: ReactNode }` and renders "Step n of 3" (`lg:hidden`) over the page's `h1`, with `aside` beside the title.
  - **`WalletSummary`** gains `showSigner?: boolean` (default `true`), passed to `WalletButton`.
  - **The fixture page.** `BorrowerFixturePage` on `/dev/borrow/:screen`, where `BorrowerScreen = 'lenders' | 'propose' | 'propose-key' | 'loans' | 'repay'`. A screen without a fixture shows a placeholder; later tasks add theirs.

- [ ] **Step 1: Write the failing test** `borrowerSteps.test.ts`:

  ```ts
  it('puts each borrower route on its step', () => {
    expect(['/borrow', '/borrow/', '/borrow/lk1abc', '/borrow/loans', '/borrow/loans/ab12/repay']
      .map(borrowerStep)).toEqual([0, 0, 1, 2, 2])
  })
  it('links Choose a lender and My loans, never Propose, and marks the step', () => {
    expect(borrowerTabs(1)).toEqual([
      { label: 'Choose a lender', to: '/borrow', current: false },
      { label: 'Propose', to: null, current: true },
      { label: 'My loans', to: '/borrow/loans', current: false },
    ])
    // My loans stays a link on Repay (step 2), back to the list
    expect(borrowerTabs(2)[2]).toEqual({ label: 'My loans', to: '/borrow/loans', current: true })
  })
  it('offers My loans on the first two steps and New loan on the third', () => {
    expect(phoneSwitch(0)).toEqual({ label: 'My loans', to: '/borrow/loans' })
    expect(phoneSwitch(1)).toEqual({ label: 'My loans', to: '/borrow/loans' })
    expect(phoneSwitch(2)).toEqual({ label: 'New loan', to: '/borrow' })
    expect(phoneSwitch(2, { choose: '/dev/borrow/lenders', loans: '/dev/borrow/loans' }).to)
      .toBe('/dev/borrow/lenders')
  })
  ```

- [ ] **Step 2: Run it.** `pnpm exec vitest run src/areas/borrow/borrowerSteps.test.ts`. Expected: FAIL, since the module does not exist.

- [ ] **Step 3: Implement `borrowerSteps.ts`** and the routes. `borrowerStep` gives:
  - 2 for `/borrow/loans` and anything under `/borrow/loans/`;
  - 1 for any other `/borrow/<x>`;
  - 0 otherwise.

- [ ] **Step 4: Run it.** Expected: PASS.

- [ ] **Step 5: Build the shell** (canvas `Borrow-D-*` top bar; phone bar from `Borrow-Lenders` and `Borrow-Loans`). It is one `<header>`, so the page has one banner. Its parts switch with `hidden lg:flex` and `lg:hidden`, so a hidden part leaves the accessibility tree.
  - **From 1024 px**, a white bar like `LenderTopBar` holds:
    - the `Logo` and "Borrow", as a link to `/`;
    - the tabs, in `<nav aria-label='Borrowing steps'>`. Each tab is a pill with its number in a circle. A tab with `to` is a `Link` with `aria-current='step'` when current. Propose is a `span`, styled as current on step 1;
    - on the right, `wallet`, which is `<WalletSummary />` with the signer, and `ThemeSwitch`.
  - **Below 1024 px:**
    - the `Logo` and "Borrow";
    - `switchLink`, as a quiet pill link at least 44 px high;
    - `compactWallet`, which is `<WalletSummary showSigner={false} />`, so the button shows the address;
    - `ThemeSwitch`.

    It wraps with no sideways scroll at 390 px.
  - **`BorrowerLayout`** has:
    - `bg-background`;
    - the top bar, from `borrowerStep(useLocation().pathname)`;
    - `main` at most 1200 px wide (`max-w-[1200px] px-4 py-7 sm:px-8 sm:py-9`);
    - a footer with "Lender console →" (`min-h-11`) and `NetworkNote`, as the console's footer;
    - `JadeUnlockModal`.

    The old `Steps` and the centred 560 px column go.
  - **The fixture page.** `BorrowerFixturePage` renders the same top bar, with dev paths and fixed wallet figures (`FIXTURE_WALLET`), over a placeholder `main`. Register `/dev/borrow/:screen` in `App.tsx` beside `/dev/lend/:screen`.

- [ ] **Step 6: Check.**
  - Run `pnpm exec tsx scripts/screens.ts /dev/borrow/lenders /dev/lend/proposals`. Expected: no `small target`, no `overflow`, and no console errors. In the 1280 shots the bar shows the three tabs; at 390 it shows "My loans".
  - Then `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: PASS, and clean.

- [ ] **Step 7: Update the demo** (the Task 1 rows), then run `pnpm exec tsc -b`. Expected: clean.

- [ ] **Step 8: Commit.** `web: the borrower app's top bar, steps as tabs on desktop and a compact bar on phones`.

---

### Task 2: Choose a lender, with the paste field

**Files:**
- Create:
  - `web/src/areas/borrow/chooseLender.ts` and `chooseLender.test.ts`;
  - `web/src/areas/borrow/ChooseLenderView.tsx`;
  - `web/src/pages/Components/borrower/LendersFixture.tsx`.
- Modify:
  - `web/src/constants/routes.ts` and `routes.test.ts` (the marker's tests go there);
  - `web/src/areas/borrow/ChooseLenderPage.tsx` (it becomes the container);
  - `web/src/components/LenderCard.tsx` (`published`);
  - `web/src/pages/Components/borrower/*`;
  - `web/scripts/demo/demo.spec.ts` (the Task 2 row).

**Interfaces:**
- Consumes (Task 1): `BorrowerTitle`.
- Produces:
  - **The path-1 marker.**
    - `borrowLenderPath(keyText: string, options?: { fromDirectory?: boolean }): string`. With `fromDirectory` it appends `?from=directory`.
    - `isFromDirectory(params: URLSearchParams): boolean`, true only for `from=directory`.
    - `proposeLink` (Profile) is unchanged: a lender's link has no marker.
  - **`pastedKeyTarget(input: string, codec: KeyCodec, ownPubkey: string | undefined)`**, returning `{ kind: 'go'; to: string } | { kind: 'error'; message: string }`.
  - **`directoryCount(shown: number, hidden: number): string`.**
  - **`LenderCard`** gains `published?: string`, the publication's age, shown muted beside the name.

- [ ] **Step 1: Write the failing tests** in `routes.test.ts` (the marker) and `chooseLender.test.ts` (the rest), with the real wasm as `proposalForm.test.ts` loads it. `KEY` is a valid `lk1` text from `keyText.test.ts`, and `OWN` is another key's x-only hex.

  ```ts
  it('marks only the directory's path', () => {
    expect(borrowLenderPath(KEY)).toBe(`/borrow/${KEY}`)
    expect(borrowLenderPath(KEY, { fromDirectory: true })).toBe(`/borrow/${KEY}?from=directory`)
    expect(isFromDirectory(new URLSearchParams('from=directory'))).toBe(true)
    expect(isFromDirectory(new URLSearchParams('from=elsewhere'))).toBe(false)
  })
  it('opens a pasted key on path 2, unmarked, and says why it will not', () => {
    expect(pastedKeyTarget(`  ${KEY}\n`, wasm, undefined)).toEqual({ kind: 'go', to: `/borrow/${KEY}` })
    expect(pastedKeyTarget('', wasm, undefined))
      .toEqual({ kind: 'error', message: 'Paste the key your lender gave you.' })
    expect(pastedKeyTarget(KEY.slice(0, -1) + 'q', wasm, undefined)).toEqual({
      kind: 'error',
      message: "That isn't a valid lending key. A character is probably wrong: copy it again from your lender's message.",
    })
    expect(pastedKeyTarget(keyTextOf(OWN), wasm, OWN))
      .toEqual({ kind: 'error', message: "That key is your own: you can't borrow from yourself." })
  })
  it('counts the lenders shown and those hidden', () => {
    expect(directoryCount(3, 0)).toBe('3 lenders')
    expect(directoryCount(1, 0)).toBe('1 lender')
    expect(directoryCount(3, 1)).toBe("3 lenders, one more hidden because its terms don't verify")
    expect(directoryCount(3, 2)).toBe("3 lenders, 2 more hidden because their terms don't verify")
    expect(directoryCount(0, 2)).toBe("2 lenders hidden because their terms don't verify")
    expect(directoryCount(0, 0)).toBe('No lenders yet')
  })
  ```

  `keyTextOf` is the wasm's `encodeLendingKey`. If the last-character swap happens to stay valid, swap two characters instead.

- [ ] **Step 2: Run them.** `pnpm exec vitest run src/areas/borrow/chooseLender.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement them.**
  - `pastedKeyTarget` is `checkPastedKey(input, codec, null, ownPubkey)` mapped to the four answers; a 64-hex paste opens its `lk1` path.
  - `directoryCount` follows the test.

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Build the page** (canvas `Borrow-Lenders`, `Borrow-D-Lenders`).
  - **`ChooseLenderView`** takes display props and slots. In order:
    - `BorrowerTitle step={0}` with "Choose a lender";
    - the redirect `note`, if any, in a `Notice role='alert'`;
    - **"Have a key from your lender?"**, an `h2` in a `bg-surface rounded-3xl` panel, holding:
      - an input labelled "Your lender's key", with placeholder "Paste it here: lk1…", `font-mono`, `spellCheck={false}`;
      - Continue (primary, `min-h-11`; on a phone it takes the row's width);
      - the error, if any, under the field, linked with `aria-describedby`;
      - the note "You can propose to it directly, whether or not it's in the directory. Names in the list below are chosen by whoever owns each key.";
    - **"Directory"**, an `h2` with `PrivacyTag kind='public'`, and `directoryCount(…)` under it;
    - the cards, as a `ul` of `li`, one column on a phone, two from 640 px and three from 1024 px. Each card is `LenderCard` with:
      - `published` from `timeAgo`, or "at an unknown time";
      - the action "Borrow from <bdi>name</bdi>", a primary `Link` to `borrowLenderPath(keyText, { fromDirectory: true })`.
  - **The states** of 6.5:
    - a skeleton of three cards while loading;
    - `LendersPendingView`'s errors, kept;
    - "No lender has published terms for TEST against tL-BTC yet." when the list is empty.

    The paste panel shows in every state but wasm loading, where Continue is disabled.
  - **`ChooseLenderPage`** (container) reads `useLenders()`, the redirect note from `location.state`, and the paste field's state. Continue runs `pastedKeyTarget` with the wasm and `ownKey`, then navigates or shows the error.
  - **The `lenders` fixture** shows the canvas's three lenders and one hidden.

- [ ] **Step 6: Check.**
  - Run `pnpm exec tsx scripts/screens.ts /dev/borrow/lenders`. Expected: no `small target`, no `overflow`, three cards across at 1280 px, and one column at 390 px.
  - Then `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: PASS, and clean.

- [ ] **Step 7: Update the demo** (the Task 2 row), then run `pnpm exec tsc -b`. Expected: clean.

- [ ] **Step 8: Commit.** `web: Choose a lender as cards, with a field for the key a lender gave you`.

---

### Task 3: Propose, by the directory and by a pasted key (important)

**Files:**
- Create:
  - `web/src/areas/borrow/proposeEntry.ts` and `proposeEntry.test.ts`;
  - `web/src/areas/borrow/proposeSend.ts` and `proposeSend.test.ts`;
  - `web/src/areas/borrow/ProposeView.tsx`;
  - `web/src/pages/Components/borrower/ProposeFixture.tsx` (screens `propose` and `propose-key`).
- Modify:
  - `web/src/areas/borrow/proposalForm.ts` and `proposalForm.test.ts` (no terms, the hints and the summary);
  - `web/src/areas/borrow/ProposalPage.tsx` (it becomes the container);
  - `web/src/areas/borrow/useLenders.ts` (`entryOf`);
  - `web/src/components/KeyCheck.tsx` (the canvas's wording);
  - `web/src/pages/Components/borrower/*`;
  - `web/scripts/demo/demo.spec.ts` (the Task 3 rows).
- Delete: `web/src/areas/borrow/ProposalSummary.tsx`.

**Interfaces:**
- Consumes:
  - from Task 2, `isFromDirectory` and `borrowLenderPath(…, { fromDirectory })`;
  - `useKeyCheck`, `KeyCheck` and `CreatePrivateOfferModal`, as they are.
- Produces:
  - **The entry.** `proposeEntry(input: ProposeEntryInput): ProposeEntry`, where:

    ```ts
    interface ProposeEntryInput {
      param: string                       // the route's :lenderKey
      fromDirectory: boolean              // isFromDirectory(searchParams)
      codec: KeyCodec | undefined         // undefined while the wasm loads
      pending: LendersPending | null      // useLenders().pending
      ownKey: string | undefined
      lenders: Lender[]                   // verified entries with terms for the pair
      entryOf: (pubkey: string) => { name: string } | undefined  // any verified entry
    }
    type ProposeEntry =
      | { kind: 'loading' }
      | { kind: 'pending'; pending: Exclude<LendersPending, { kind: 'loading' }> }
      | { kind: 'redirect'; to: string; note?: string }
      | { kind: 'directory'; lender: Lender }                      // path 1
      | { kind: 'pasted'; pubkey: string; keyText: string; name?: string; pair?: PairTermsInput } // path 2
    ```
  - **The send gate.** `proposeSend(input): { sendTo: string | null; blocked: ProposeBlock | null }`, where:

    ```ts
    type ProposeBlock = 'key' | 'form' | 'tip' | 'coins-loading' | 'coins' | 'unsent'
    proposeSend({
      path: 'directory' | 'pasted',
      keySendTo: string | null,   // useKeyCheck's view.sendTo; ignored on path 2
      entryPubkey: string,        // the directory lender's key (path 1) or the route's (path 2)
      hasProposal: boolean, tipHeight: number, coinsLoading: boolean,
      coinProblem: string | null, hasUnsentCreation: boolean,
    })
    ```
  - **The form rules** in `proposalForm.ts`. `openProposalForm`, `editProposalForm` and `proposalOfForm` take `pair: PairTermsInput | null`, where `null` means no published terms. Two functions are added:
    - `proposalHints(wasm, pair: PairTermsInput | null, pairInfo, principalText: string): Record<keyof ProposalForm, string | null>`;
    - `summaryFigures(proposal: ProposalAmounts, pairInfo: TermsPair): { repayment: string; interest: string; collateral: string }`.
  - **`useLenders()`** also returns `entryOf(pubkey)`: the verified directory entry's name, from `useDirectory().lookup`.

- [ ] **Step 1: Write the failing tests.**

  **`proposeEntry.test.ts`.**
  - `ACME` is a `Lender` built from a valid key (`pubkey`, `keyText`), the name `'Acme Capital'` and the terms of `proposalForm.test.ts`.
  - `OTHER` is another valid key.
  - `base` is `{ codec: wasm, pending: null, ownKey: OWN, lenders: [ACME], entryOf: () => undefined }`.

  ```ts
  it('waits for the wasm and the directory, and shows what failed', …)
  // codec undefined → 'loading'; pending { kind: 'loading' } → 'loading';
  // pending { kind: 'directory-error', … } → { kind: 'pending', pending }, on either path
  it('redirects an old hex link to its lk1 path, keeping the directory marker', …)
  // param = ACME.pubkey (hex), fromDirectory true → { kind: 'redirect', to: `/borrow/${ACME.keyText}?from=directory` }
  it('sends a key that is not a key, or the wallet's own, back to the list with a note', …)
  // param 'nonsense' → redirect '/borrow', note "That isn't a valid lending key. Choose a lender below."
  // param = own key text → note 'That key is your own: you cannot borrow from yourself. Choose a lender below.'
  it('opens path 1 only for a marked key that is a listed lender', …)
  // fromDirectory true, param ACME.keyText → { kind: 'directory', lender: ACME }
  it('never lets the marker fall through to path 2', …)
  // fromDirectory true, param OTHER (valid, unlisted) → redirect '/borrow', note
  // 'That lender is no longer listed with verified terms. Choose a lender below, or paste the key your lender gave you.'
  it('opens path 2 for an unmarked key, with the name and terms of its verified entry', …)
  // fromDirectory false, param ACME.keyText → { kind: 'pasted', pubkey, keyText, name: 'Acme Capital', pair: ACME.pair }
  // param OTHER, entryOf → { name: 'Lookalike' } → pasted with name 'Lookalike' and no pair
  // param OTHER, entryOf → undefined → pasted with neither
  ```

  **`proposeSend.test.ts`.** `ready` is `{ hasProposal: true, tipHeight: 100, coinsLoading: false, coinProblem: null, hasUnsentCreation: false }`.

  ```ts
  it('sends path 1 only where the key check allows', () => {
    expect(proposeSend({ ...ready, path: 'directory', keySendTo: null, entryPubkey: A }))
      .toEqual({ sendTo: null, blocked: 'key' })
    expect(proposeSend({ ...ready, path: 'directory', keySendTo: A, entryPubkey: A }))
      .toEqual({ sendTo: A, blocked: null })
    // a sendTo that is not the directory's key fails closed
    expect(proposeSend({ ...ready, path: 'directory', keySendTo: B, entryPubkey: A }))
      .toEqual({ sendTo: null, blocked: 'key' })
  })
  it('sends path 2 to the route's key, whatever the paste field says', () => {
    expect(proposeSend({ ...ready, path: 'pasted', keySendTo: null, entryPubkey: B }))
      .toEqual({ sendTo: B, blocked: null })
  })
  it('names the first thing that blocks sending', () => {
    // in this order: key, form (no proposal), tip (0), coins-loading, coins (a problem), unsent
    // each with sendTo kept as the gate gave it, so the view can still say where it would go
  })
  ```

  **`proposalForm.test.ts`**, added to the existing file (`PAIR_INFO` is its TEST and tL-BTC pair):

  ```ts
  describe('without published terms', () => {
    it('opens empty', () => {
      expect(openProposalForm(wasm, null, PAIR_INFO).form)
        .toEqual({ principal: '', days: '', collateral: '', aprPercent: '' })
    })
    it('leaves the collateral as typed when the principal changes', …)
    it('keeps the app-wide limits, and only those', () => {
      const errors = (form: ProposalForm) => proposalOfForm(wasm, null, PAIR_INFO, form).errors
      const ok = { principal: '5000', days: '90', collateral: '0.085', aprPercent: '7' }
      expect(proposalOfForm(wasm, null, PAIR_INFO, ok).proposal).toMatchObject({
        principal: 5_000_000n, collateral: 8_500_000n, days: 90, aprBps: 700,
        repayment: repaymentAt(wasm, 5_000_000n, 700, 90),
      })
      expect(errors({ ...ok, principal: '0' })?.principal).toBe('Enter an amount above zero.')
      expect(errors({ ...ok, days: '3651' })?.days).toBe('Enter a whole number of days, 1 to 3,650.')
      expect(errors({ ...ok, collateral: '175921.86044417' })?.collateral)   // 2^44 + 1 base units
        .toBe('The collateral is more than a lender can accept: ask for less.')
      expect(errors({ ...ok, aprPercent: '3000', days: '90' })?.aprPercent)
        .toBe('The interest over this term cannot be above 655.35 % of the principal.')
      // a principal below any lender's minimum is fine here: no terms apply
      expect(errors({ ...ok, principal: '0.001' })).toBeNull()
    })
  })
  it('hints the lender's limits, or the app's without terms', () => {
    expect(proposalHints(wasm, PAIR, PAIR_INFO, '5000')).toEqual({
      principal: '1,000 to 50,000 TEST', days: '30 to 180 days',
      collateral: `At least ${leastText} for this amount`, aprPercent: 'At least 6 %',
    })
    expect(proposalHints(wasm, null, PAIR_INFO, '5000'))
      .toEqual({ principal: null, days: '1 to 3,650 days', collateral: null, aprPercent: null })
  })
  it('writes the summary's figures', () => {
    expect(summaryFigures({ principal: 5_000_000n, collateral: 8_500_000n, repayment: 5_086_300n,
      days: 90, aprBps: 700 }, PAIR_INFO))
      .toEqual({ repayment: '5,086.30 TEST', interest: '86.30 TEST', collateral: '0.085 tL-BTC' })
  })
  ```

  In the hints test, use the pair the file already defines. `leastText` is `amountText(wasm.minCollateral(…))` with the symbol, as the existing collateral test computes it. Where the existing pair's figures differ from the canvas's, assert the existing pair's figures in the same wording.

- [ ] **Step 2: Run them.** `pnpm exec vitest run src/areas/borrow`. Expected: FAIL, on the new modules and the `null` pair.

- [ ] **Step 3: Implement the rules.**
  - **`proposeEntry`** runs in this order:
    1. the codec, then `parseRouteKey`. A legacy hex key redirects, keeping the marker; an invalid one redirects with its note.
    2. `pending`;
    3. the wallet's own key;
    4. the marker, which gives path 1 for a listed lender and the redirect otherwise;
    5. path 2.
  - **The form without terms.**
    - `proposalOfForm(wasm, null, …)` replaces `proposalFormErrors` with the app-wide checks:
      - each field parsed as `proposalFormErrors` parses it, with the same messages for a malformed number;
      - a principal above zero;
      - whole days from 1 to `MAX_TERM_DAYS`, with the text `lenderTerms` already uses for that range;
      - collateral and APR parsed.
    - Then the existing repayment, 655.35 % and `offerBoundsErrors` checks run, unchanged.
    - `editProposalForm(…, null, …)` sets the field alone.
  - **`proposalHints`** moves `ProposalPage`'s `fieldHints` into the module as strings.

- [ ] **Step 4: Run them.** Expected: PASS, the existing `proposalForm` tests included.

- [ ] **Step 5: Build the page** (canvas `Borrow-Propose`, `Borrow-D-Propose`, `Borrow-ProposeKey`). The form is keyed by `` `${entry.kind}:${pubkey}` ``, so nothing typed or ticked carries over to another lender or path. `<name>` below is the lender's name in `<bdi>`, or "the lender".
  - **`ProposalPage`** (container) does the following.
    - It reads:
      - `useParams`;
      - `useSearchParams` (`isFromDirectory`);
      - `useLenders()`;
      - `useKeyCheck({ expectedPubkey, ownPubkey, codec })`, called in a path-1 component, since a hook cannot be conditional;
      - and what `ProposalFormView` reads today: the tip, the coins, the fee rate and the saved transactions.
    - It renders the view per `proposeEntry`:
      - `loading`: a skeleton of the two columns;
      - `pending`: `LendersPendingView`;
      - `redirect`: `<Navigate replace … state={{ note }}/>`;
      - otherwise, the page.
    - On Lock collateral and send, it opens `CreatePrivateOfferModal` with the draft. The draft's `lender` is:
      - `pubkey`: `sendTo`;
      - `keyText`: `codec.encodeLendingKey(sendTo)`;
      - `name`: only on path 1, or on path 2 with an entry.

      Everything else in the draft is as today.
    - "Propose to the key you pasted instead" navigates to `borrowLenderPath(keyText)`, without the marker.
  - **`ProposeView`** has two columns: 999 1 560 px on the left, and 1 1 340 px for the right-hand `aside` (`bg-surface rounded-3xl shadow-panel`). They stack below about 900 px. The view holds the following.
    - **The back link.** "All lenders" (`min-h-11`), to Choose a lender.
    - **The title.** `BorrowerTitle step={1}`, with one of:
      - path 1: "Propose a loan to <name>", with "<short key>, from the directory" under it;
      - path 2, with or without an entry: "Propose a loan to this key". Its name shows only in the key panel's sentence, as the name its owner chose, so a lookalike's link never reads like a checked lender.
    - **The key slot.**
      - Path 1: `KeyCheck`.
      - Path 2: a `surface-night rounded-3xl` panel. It holds "Lender's key", `LendingKey form='full'`, and "A valid lending key" with a check icon. Then one of:
        - no entry: "It isn't in the directory, so there's no name and no published terms. That's fine if your lender gave you the key directly.";
        - an entry with terms: "Listed in the directory as <name>, a name its owner chose. Its published terms apply below.";
        - an entry without terms for the pair: "Listed in the directory as <name>, a name its owner chose. It has published no terms for TEST against tL-BTC."

        The panel ends with a "Use a different key" link to `/borrow`.
    - **"Your loan".** An `h2`, with `PrivacyTag kind='private'` and "Only you and <name> can read these figures." The four fields follow, two by two from 640 px, labelled You borrow, For, You lock and At APR, with units TEST, days, tL-BTC and %. Each field's `description` is its `proposalHints` entry, and its `errorMessage` is as today.
    - **Without terms**, a `Notice`: "**No terms to check against.** Use the figures you agreed with your lender. Their console will mark this proposal "No terms published", and they decide on it by hand."
    - **The message.** `MessageField channel='creation'`, labelled "Private message to <name> (optional)". The note "It is not part of the loan's terms, and nothing enforces it." is kept.
    - **The aside**, in this order:
      - **The summary.** A `section aria-label='Summary'`. Its first `p` is "You repay <repayment> by <date>." in `text-section font-display`. Its second `p` is "That's <interest> of interest. Pay it in installments or all at once; each installment gives back its share of your <collateral>. If you haven't repaid by then, <name> keeps what's left of it." Without a proposal it reads "Bring each field within the terms to see what you repay." (or "Fill in each field to see what you repay." without terms).
      - **`OutsiderView`**, with the rows:
        - Principal (hidden);
        - Collateral (hidden);
        - "That a private loan was created" with the value "at its block" (shown).
      - **The notices**: the coins problem and the unsent creation, kept from today.
      - **The button.** "Lock collateral and send" (primary, full width).
      - **Under the button**, the blocked reason, as `p role='status'`:
        - `key`: "Paste <name>'s key, or confirm you want to send without it.";
        - `tip`: "Loading the chain tip…";
        - `coins-loading`: "Loading your coins…";
        - `form`, `coins` and `unsent`: nothing more, since the fields and notices already say why.

        Then "Until <name> accepts, you can cancel and take your collateral back."
  - **`KeyCheck`'s wording**, from the canvas. Spec 5.4 fixes the empty state's warning, and it stays.
    - The empty state's warning is preceded by "**You haven't checked this key.**".
    - The different state reads "**This is a different key.** The directory's <name> uses another key. Don't send this proposal to it."
    - The invalid state reads "**This isn't a valid lending key:** a character is probably wrong. Copy it again from <name>'s message." The canvas's "its checksum doesn't add up" is left out, since the state also covers a wrong prefix or length.
  - **The fixtures.**
    - `propose`: path 1 with the canvas's figures, `KeyCheck` in the matching state, and a static aside.
    - `propose-key`: path 2 without an entry, with the notice.

- [ ] **Step 6: Check.**
  - Run `pnpm exec tsx scripts/screens.ts /dev/borrow/propose /dev/borrow/propose-key`. Expected: no `small target`, no `overflow`, and two columns at 1280 px that stack at 390 px.
  - Then `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: PASS, and clean.

- [ ] **Step 7: Update the demo** (the Task 3 rows), then run `pnpm exec tsc -b`. Expected: clean.

- [ ] **Step 8: Commit.** `web: Propose checks the lender's key, and proposes to a pasted key with or without terms`.

**Rulings carried by this task:**
- **The creation keeps its dialog.** Spec 6.4 lists the dialogs that stay, and section 10 moves only Review and Repay to pages. 5.6 names a confirmation for "Lock collateral and send", and "Broadcast again" from My loans needs the dialog with no draft. If this is wrong, the creation moves into the aside's panel later, with `PrivateTxPanel`.
- **Path 1 is marked in the URL**, with `?from=directory`, not in history state. A copied or reloaded URL keeps the check, and a marker on a key that is no longer listed goes back to the list. Path 1 is only ever stricter than path 2.
- **A directory that fails to load blocks both paths**, with Try again. Path 2 cannot say whether the key is listed and which terms apply. The scan needs the same indexer, so a lender's link waits only while the indexer is down.
- **Path 2's title is "Propose a loan to this key", with or without a directory entry.** The canvas's "the key you pasted" is wrong for a lender's link. A listed key's name shows in the key panel, not the title, since nothing checks the key on path 2.
- **On a phone, the message comes before the summary.** The DOM follows the desktop's columns, where the canvas's phone has it after the summary.

---

### Task 4: The Repay page (important)

**Files:**
- Create:
  - `web/src/areas/borrow/repay/repayEntry.ts` and `repayEntry.test.ts`;
  - `web/src/areas/borrow/repay/repayFacts.ts` and `repayFacts.test.ts`;
  - `web/src/areas/borrow/repay/RepayView.tsx`, `RepayPanel.tsx` and `RepayPage.tsx`;
  - `web/src/pages/Components/borrower/RepayFixture.tsx`.
- Modify:
  - `web/src/App.tsx` (the route, under `/borrow`, in `WalletGate`);
  - `web/src/areas/lend/testItems.ts` (a `role` option for borrower items);
  - `web/src/privateLending/offerView.ts` and `web/src/areas/lend/review/reviewEntry.ts` (`UNSENT_WITHOUT_TIP_NOTE` moves);
  - `web/src/areas/borrow/MyLoansPage.tsx`: Repay and a saved payment's "Broadcast again" become `Link`s styled with `buttonVariants`, and the repay modal case goes;
  - `web/src/pages/Components/borrower/*`;
  - `web/scripts/demo/demo.spec.ts` (the Task 4 rows).
- Delete: `web/src/components/modals/private/RepayPrivateOfferModal.tsx`.

**Interfaces:**
- Consumes:
  - from Task 1, `RoutePath.BorrowRepay`, `borrowRepayPath` and `BorrowerTitle`;
  - from plan 3, `PrivateTxPanel`, `useOfferExecute` and `privateTxsLoaded`.
- Produces:

  ```ts
  type PayState =
    | { kind: 'ready' }
    | { kind: 'unsent'; record: PrivateTxRecord; sendable: boolean }
    | { kind: 'processing' }
    | { kind: 'waiting'; note: string }
    | { kind: 'blocked'; note: string }
  type RepayEntry =
    | { kind: 'loading' } | { kind: 'failed' } | { kind: 'missing' }
    | { kind: 'closed'; status: BorrowerStatus }
    | { kind: 'open'; item: OpenedOfferItem; pay: PayState }
  repayEntry({ txid, offers: { data?: PrivateOfferItem[]; isError: boolean }, tipHeight,
    privateTxs, txsLoaded, loan: { figures?: LoanFigures; error?: Error } }): RepayEntry
  // repayFacts.ts
  loanSoFar(input: { paid: bigint; owed: bigint; total: bigint; held?: bigint }, fmt: AmountFormat): FigureView[]
  paymentEffect(input: { plan: RepayPlan; owed: bigint; held?: bigint; total: bigint; repayment: bigint }, fmt: AmountFormat): FigureView[]
  repaySummary(input: { unsent: boolean; installment: boolean; plan?: RepayPlan; owed?: bigint; held?: bigint; total: bigint; repayment: bigint }, fmt: AmountFormat): TransactionSummaryRow[]
  dueLine(blocksLeft: number | null, nowMs: number): string | null
  ```

- [ ] **Step 1: Write the failing tests.**

  **`repayEntry.test.ts`.** Build items with `item()` from `testItems.ts`, with `role: 'borrower'`. An active loan's candidate lists `active_offer` unspent, the principal spent, and the claim as `repaymentBorrowerNftOutpoint` needs it.
  - `figures` is a `LoanFigures` with `remaining: 12_795_900n`.
  - The saved records are `'private_installment'` and `'private_repay_offer'`.

  ```ts
  it('waits for the scan, and says when it failed with nothing loaded', …)        // 'loading' / 'failed'
  it('does not know a loan that is not among the opened ones this wallet borrowed', …) // 'missing'
  it('says what became of a loan that is not active', …)
  // pending → { kind: 'closed', status: { kind: 'waiting' } }; repaid, cancelled, liquidated likewise
  it('reaches a saved payment even when the loan closed since, as My loans' row does', …)
  // liquidated, with an unsent 'private_repay_offer' record → open, pay { kind: 'unsent', record, sendable: true }:
  // its broadcast fails, and the page then offers Discard; never a closed page with no way to discard
  // txsLoaded false on a liquidated loan → open, pay waiting, until the records say whether one is saved
  it('asks to receive the principal before any payment', …)
  // principal unspent → open, pay { kind: 'blocked', note: 'Receive your principal first: once you repay, it can no longer be received.' }
  it('offers nothing until this browser's records have loaded', …)
  // txsLoaded false → pay { kind: 'waiting', note: 'Checking this browser for a saved payment…' }
  it('offers to broadcast a saved payment again, never a fresh one', …)
  // an installment record, broadcastStatus 'built', tip before the term → pay { kind: 'unsent', record, sendable: true }
  // a full-repayment record past the term → sendable true (a repayment is never blocked by the term)
  it('offers only to discard a saved installment whose term passed, and waits without a tip', …)
  // installment record, tip at the expiry → sendable false; tip 0 → pay { kind: 'waiting', note: UNSENT_WITHOUT_TIP_NOTE }
  it('waits while this browser's payment confirms', …)                         // 'processing'
  it('waits for the loan, and says when its read failed or what it owes is unknown', …)
  // no figures, no error → waiting 'Reading the loan…'
  // error → blocked `The loan could not be read: ${ErrorHandler.describe(asBorrowerError(error))}`
  // figures with remaining undefined → blocked with borrowerView's note
  it('offers a payment once the loan is read', …)                              // pay { kind: 'ready' }
  ```

  `UNSENT_WITHOUT_TIP_NOTE` moves from `reviewEntry.ts` to `offerView.ts` (Global Constraints), and Review imports it from there.

  **`repayFacts.test.ts`.**
  - `fmt` writes TEST (3 decimals) and tL-BTC (8 decimals), as the lender's tests do.
  - The loan is `total: 27_000_000n`, `repayment: 15_295_900n`, `owed: 12_795_900n`, `paid: 2_500_000n` and `held: 22_587_053n`.
  - `installment` is `repayPlan({ remaining: owed, amountText: '3000', decimals: 3, symbol: 'TEST', tipHeight: 100, expiry: 10_000, installmentCount: 1 })`.

  ```ts
  it('lists the loan so far', () => {
    expect(loanSoFar({ paid, owed, total, held }, fmt).map(f => [f.label, f.value])).toEqual([
      ['Paid so far', '2,500 TEST'], ['Still owed', '12,795.9 TEST'],
      ['Collateral released', '0.04412947 tL-BTC'], ['Collateral left', '0.22587053 tL-BTC'],
    ])
    expect(loanSoFar({ paid, owed, total }, fmt)).toHaveLength(2) // the collateral is not read yet
  })
  it('says what an installment releases and leaves, and what the full repayment gives back', () => {
    const release = releaseForPayment({ total, repayment, owed, held }, 3_000_000n)!
    expect(paymentEffect({ plan: installment, owed, held, total, repayment }, fmt)).toEqual([
      { label: 'Collateral released', value: fmt.collateral(release) },
      { label: 'Collateral left after it', value: fmt.collateral(held - release) },
      { label: 'Still owed after it', value: '9,795.9 TEST' },
    ])
    // the full plan: [{ 'You repay', fmt.principal(owed) }, { 'Collateral back to you', fmt.collateral(held) }]
  })
  it('keeps the stepper's summary rows of the dialog it replaces', …)
  // installment → 'You pay', 'Still owed after it', 'Collateral released', 'Collateral left after it'
  // unsent installment → [{ 'You pay', 'The saved installment' }]
  it('writes when the loan is due', () => {
    const now = Date.UTC(2026, 11, 2, 12)
    expect(dueLine(74 * 1440, now)).toBe('Due in 74 days, by 14 February 2027')
    expect(dueLine(-2 * 1440, now)).toBe('Overdue by 2 days')
    expect(dueLine(0, now)).toBe('Due now')
    expect(dueLine(null, now)).toBeNull()
  })
  ```

  The expected strings use `fmt` as the lender's tests define it. Adjust the grouping (for example "12,795.9") to what that `fmt` writes, not to the canvas's two decimals.

- [ ] **Step 2: Run them.** `pnpm exec vitest run src/areas/borrow/repay`. Expected: FAIL.

- [ ] **Step 3: Implement them.**
  - **`repayEntry`** puts this browser's saved payment first, as `offerActionState` does for the row that links here:
    1. the scan;
    2. the item;
    3. the records loaded, whatever the status;
    4. the saved payment (`offerTxState(…, ['private_installment', 'private_repay_offer'])` with `borrowerSendable`), whatever the status;
    5. processing;
    6. `borrowerStatus`, where everything but `active` and `accepted` is `closed`, and `accepted` is blocked with the receive-first note;
    7. `borrowerView(item, tipHeight, figures)`. Anything but `repay` is blocked with its note;
    8. the loan's read.
  - **`repaySummary`** moves the dialog's `summary` memo verbatim. `paymentEffect` uses `releaseForPayment`, and `dueLine` capitalises `dueText` and adds `formatDay(dateAfterBlocks(…))` when due.

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Build the page** (canvas `Borrow-Repay`, `Borrow-D-Repay`). `<name>` is the lender's name in `<bdi>`, or "the lender".
  - **`RepayPage`** (container) reads:
    - `usePrivateOffers`, `useDirectory().lookup` and `useBlockHeight`;
    - `usePendingTransactions` (`privateTxs`, `privateTxsLoaded`);
    - `useLoan(item)`, with `useReadError`.

    It is keyed by `offerTxid`. Like Review, it holds the item once a run starts (`held`), and keeps the panel until "Done", whatever the entry says meanwhile. It renders:
    - `loading`: a skeleton of the two columns;
    - `failed`: `OffersLoadError`;
    - `missing`: "This loan isn't among yours." with a link to My loans;
    - `closed`: the status in words, with a link to My loans. The words are:
      - waiting: "The lender hasn't accepted this proposal yet.";
      - repaid: "You repaid this loan.";
      - cancelled: "You cancelled this proposal.";
      - collateral taken: "The lender took the collateral: this loan can no longer be repaid.";
      - not accepted: "Its term passed before the lender accepted.";
    - `open`: `RepayView`.
  - **`RepayView`** has the following parts.
    - **The back link.** "My loans" (`min-h-11`).
    - **The title.** `BorrowerTitle step={2}` with "Repay <name>". `dueLine(…)` goes under it, with a warning `StatusPill` when it is overdue.
    - **The left column**: `section aria-labelledby` "This loan so far", holding `loanSoFar` as `Figure`s, with `PrivacyTag kind='private'`.
    - **The right column**, the `aside` (`bg-surface rounded-3xl shadow-panel`): `RepayPanel`.
    - **Columns** follow Review's flex-wrap. On a phone the loan so far comes first, as in the phone canvas.
  - **`RepayPanel`** (container) is a `section` labelled by its `h2` "Your payment". It holds `PrivateTxPanel`, with these parts:
    - **The amount field.** It is labelled "You pay now", with the unit TEST, and starts at what the loan owes. The quiet button "All I owe: <owed>" restores it.
    - **The plan's pill:**
      - "This is an installment" (neutral);
      - "This repays the loan in full" (good).
    - **`paymentEffect`**, as `Figure`s, with `PrivacyTag kind='private'` and "Only you and <name> can read the amount."
    - **Kept from the dialog:**
      - the installment warning;
      - the past-term notice;
      - the low-balance notice;
      - the read and unknown-owed notices;
      - `MessageField channel='signed'`, labelled "Private message to <name> (optional)", with its note per plan.
    - **The action.** "Pay <amount>" for an installment, or "Repay <amount>", from `borrowerActions` as the dialog names it.
    - **Under the action:**
      - "Each installment is its own transaction with its own fee. <name> claims it separately." (installments only);
      - `PrivacyTag kind='public'` with "That the loan received a payment, at its block. Not how much." The full repayment reads "That the loan was repaid, at its block. Not how much."
    - **The build, the plan and `beforeBroadcast`** move verbatim from `RepayPrivateOfferModal`, run through `useOfferExecute({ item, kind, requires: 'active_offer', build, beforeBroadcast })`.
    - **`kind`, `unsentTx` and `unsentBlockedNote`** come from `repayBroadcast(pay.kind === 'unsent' ? pay.record : undefined, plan, tipHeight, expiry)`, as in the dialog.
    - **The form** shows when `started`, `pay.kind === 'ready'` or `pay.kind === 'unsent'`. Otherwise the panel shows its heading, the facts and the state's note, as `AcceptPanel` does.
    - **`disabled`** is the dialog's condition, or `pay.kind !== 'ready'`, as `AcceptPanel` adds it: a fresh payment never starts beside a saved one.
    - **"Done"** and a discard navigate to My loans.
  - **The `repay` fixture** shows the canvas's figures, with an installment of 3,000 typed and a static panel.

- [ ] **Step 6: Check.**
  - Run `pnpm exec tsx scripts/screens.ts /dev/borrow/repay`. Expected: no `small target`, no `overflow`, two columns at 1280 px, and one at 390 px with the loan so far first.
  - Then `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts`. Expected: PASS, and clean.

- [ ] **Step 7: Update the demo** (the Task 4 rows), then run `pnpm exec tsc -b`. Expected: clean.

- [ ] **Step 8: Commit.** `web: the borrower repays on its own page, in installments or in full`.

**Rulings carried by this task:**
- **Repay's columns follow Review's.** The loan so far is on the left and the payment panel on the right; the canvas puts the amount on the left. `PrivateTxPanel` runs a form and its button as one panel, and replaces both with the stepper while it runs. If the owner wants the canvas's order, the panel moves left.
- **Navigation is blocked while a payment is signed or broadcast** (`PrivateTxPanel`), as on Review. A reload leaves the saved record, which the page then offers to broadcast again.

---

### Task 5: My loans as cards

**Files:**
- Create:
  - `web/src/areas/borrow/loanCard.ts` and `loanCard.test.ts`;
  - `web/src/areas/borrow/MyLoansView.tsx`;
  - `web/src/pages/Components/borrower/LoansFixture.tsx`.
- Modify:
  - `web/src/areas/borrow/MyLoansPage.tsx` (it becomes the container);
  - `web/src/privateLending/offerView.ts` (`labels.cancel`) and its test;
  - `web/src/components/modals/private/CancelPrivateOfferModal.tsx`: its label, eyebrow and title become "Cancel and take collateral back";
  - `web/src/pages/Components/borrower/*`;
  - `web/scripts/demo/demo.spec.ts` (the Task 5 rows).

**Interfaces:**
- Consumes:
  - from Task 4, `borrowRepayPath` and `dueLine`;
  - `borrowerStatus`, `borrowerView`, `offerActionState`, `useCollateralLeft`, `MessagesLink` and the dialogs, as they are.
- Produces:

  ```ts
  type CardTitle =
    | { kind: 'waiting' | 'accepted' | 'named'; name?: string } // the view writes each, the name in <bdi>
    | { kind: 'unopened' }
  interface LoanCardView {
    title: CardTitle
    pill?: PillView
    loanLine?: string            // '5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days.'
    lines: string[]
    owed?: { owed: string; repaid: string; ratio: number }   // ratio 0..1, for the bar
    collateral?: FigureView[]
  }
  loanCard(input: {
    status: BorrowerStatus | null    // null: the item did not open
    terms?: { principal: bigint; collateral: bigint; repayment: bigint; expiry: number }
    createdAt?: number               // the indexer's creation height
    aprBps?: bigint; termDays?: number
    loan?: LoanFigures
    collateral: { kind: 'known'; released: bigint; left: bigint } | { kind: string }
    name?: string; tipHeight: number; nowMs: number; blockedNote?: string | null
  }, pair: TermsPair): LoanCardView
  loanTotals(loans: { status: BorrowerStatus; principal: bigint; remaining?: bigint }[],
    pair: TermsPair): string[]
  ```

- [ ] **Step 1: Write the failing tests** `loanCard.test.ts`. `PAIR_INFO` is TEST (3) and tL-BTC (8), `tip` is 100_000 and `now` is `Date.UTC(2026, 11, 2, 12)`. Amounts are written as My loans writes them today (`amountText` and the symbol); repayments use two decimals, as `loanAmounts` does.

  ```ts
  const terms = { principal: 5_000_000n, collateral: 8_500_000n, repayment: 5_086_300n, expiry: tip + 74 * 1440 }
  it('writes a waiting proposal', () => {
    expect(loanCard({ status: { kind: 'waiting' }, terms, createdAt: tip - 10, aprBps: 700n,
      termDays: 90, name: 'Acme Capital', tipHeight: tip, nowMs: now, collateral: { kind: 'none' } },
      PAIR_INFO)).toEqual({
      title: { kind: 'waiting', name: 'Acme Capital' },
      loanLine: '5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days.',
      lines: ['Sent 10 min ago'],
    })
  })
  it('asks to receive an accepted loan, and dates its repayment from its creation', () => {
    const card = loanCard({ status: { kind: 'accepted' }, terms, … }, PAIR_INFO)
    expect(card.pill).toEqual({ tone: 'good', text: 'Ready to receive' })
    expect(card.lines).toEqual([
      'Your 5,000 TEST is locked for you in the loan. Receive it to move it to your wallet.',
      'Repay 5,086.30 TEST by 14 February 2027.',
    ])
  })
  it('counts what an active loan still owes, and what it repaid of the whole', () => {
    const card = loanCard({ status: { kind: 'active', blocksLeft: 74 * 1440, paid: 2_500_000n },
      terms: { ...terms, repayment: 15_295_900n }, loan: { remaining: 12_795_900n, … },
      collateral: { kind: 'known', released: 4_412_947n, left: 22_587_053n }, … }, PAIR_INFO)
    expect(card.pill).toEqual({ tone: 'neutral', text: 'Due in 74 days' })
    expect(card.owed).toEqual({ owed: '12,795.90 TEST still owed',
      repaid: '2,500 of 15,295.90 TEST repaid', ratio: 2_500_000 / 15_295_900 })
    expect(card.collateral).toEqual([
      { label: 'Collateral released', value: '0.04412947 tL-BTC' },
      { label: 'Still locked', value: '0.22587053 tL-BTC' },
    ])
  })
  it('says nothing is due without a tip, and warns once a loan is overdue', …)
  // blocksLeft null → no pill; -2 * 1440 → { tone: 'warning', text: 'Overdue by 2 days' }
  it('waits for an active loan's read, never showing it as owing nothing', …)
  // loan undefined → owed undefined, lines ['Reading what this loan still owes…']
  it('closes a repaid, cancelled or liquidated loan in one line', …)
  // repaid → pill neutral 'Repaid', lines ['5,086.30 TEST repaid in full. Your 0.085 tL-BTC came back to you.']
  // cancelled → 'Cancelled', ['You cancelled it. Your 0.085 tL-BTC came back to you.']
  // collateralTaken → warning 'Collateral taken', ['The term ended before the loan was repaid: the lender took the collateral.']
  // notAccepted → warning 'Not accepted in time'
  it('names a loan this wallet could not open, with why', …)
  // status null → { title: { kind: 'unopened' }, lines: [blockedNote] }
  it('totals what is owed, ready and waiting, and says when a loan is unread', () => {
    expect(loanTotals([active(12_795_900n), accepted(10_000_000n), waiting()], PAIR_INFO))
      .toEqual(['12,795.90 TEST still owed', '10,000 TEST ready to receive', '1 proposal waiting for a lender'])
    expect(loanTotals([active(12_795_900n), active(undefined)], PAIR_INFO)[0])
      .toBe('At least 12,795.90 TEST still owed')
    expect(loanTotals([], PAIR_INFO)).toEqual([])
  })
  ```

  `active(remaining)`, `accepted(principal)` and `waiting()` are local helpers that build the input rows. The soonest due date is the card's, not the totals', which keeps the totals free of the tip.

- [ ] **Step 2: Run them.** `pnpm exec vitest run src/areas/borrow/loanCard.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement them.**
  - **`loanCard`:**
    - "Sent <formatBlockSpan(tip − createdAt)> ago", only while the tip and the height are known;
    - the accepted card's date is `formatDay(dateAfterBlocks(now, expiry − tip))`, or "by block <expiry>" without a tip;
    - the pill comes from `dueLine`'s words without the date.
  - **`loanTotals`** sums the known remainders, and prefixes "At least" when an active loan has none.
  - **`offerView`:** `labels.cancel` becomes "Cancel and take collateral back", with its test updated.

- [ ] **Step 4: Run them.** `pnpm exec vitest run src/areas/borrow src/privateLending/offerView.test.ts`. Expected: PASS.

- [ ] **Step 5: Build the page** (canvas `Borrow-Loans`, `Borrow-D-Loans`).
  - **`MyLoansPage`** (container) keeps today's reads, sorting, modals and new-proposal rows. For each card it computes:
    - `termDays` from `termBlocksOf(expiry, createdAt) / BLOCKS_PER_DAY`;
    - `aprBps` from `wasm.aprBps(principal, repayment, termBlocks)`, both left out while the wasm or the figures are unknown;
    - the action from `offerActionState`, as today.
  - **`MyLoansView`** has these parts.
    - **The title.** `BorrowerTitle step={2}` with "My loans". On desktop, `PrivacyTag kind='private'` and "Only you and each lender can read these loans." sit beside it; on a phone they are a footer line under the list. `ScanNote` is kept.
    - **The totals**, from 1024 px only (`max-lg:hidden`). `loanTotals` is a row of `bg-surface rounded-3xl` figures, shown once the scan answered and when it has any.
    - **The cards**, a `ul` of `li`: one column, and two from 1024 px. Each card is `bg-surface rounded-3xl`, with:
      - the title: "Waiting for <name>", "<name> accepted", "<name>" or "Your loan";
      - the pill;
      - the loan line (muted);
      - the lines;
      - for an active loan: the owed figure in `font-display text-section`, the repaid line, a bar (`role='progressbar'` with `aria-valuenow` in percent and an `aria-label` of the repaid line), and the collateral `Figure`s;
      - the action row.
    - **The action row.**
      - Repay, and a saved payment's "Broadcast again", are `Link`s to `borrowRepayPath` (Task 4).
      - "Cancel and take collateral back", "Receive <amount>", Discard and the creation's "Broadcast again" are buttons, as today.
      - `MessagesLink` and the state's note are kept.
    - **The new proposals' cards**, "Your new proposal" with Not sent, Sending or Sent, come first, as today.
    - **The states** of 6.5:
      - skeleton cards while the scan loads;
      - `OffersLoadError` when it fails with nothing loaded, never "no loans";
      - empty: "You have no loans yet. Choose a lender, or paste the key your lender gave you." with "Choose a lender".
  - **The `loans` fixture** shows the canvas's four cards and a new proposal that was not sent.

- [ ] **Step 6: Check.**
  - Run `pnpm exec tsx scripts/screens.ts /dev/borrow/loans`. Expected: no `small target`, no `overflow`, the totals and two columns at 1280 px, and one column at 390 px.
  - Then `pnpm test && pnpm exec tsc -b && pnpm exec eslint src scripts && VITE_DEBUG_MNEMONIC= pnpm build`. Expected: PASS, clean, and a build with no `/dev/` module in `dist`.

- [ ] **Step 7: Update the demo** (the Task 5 rows), then run `pnpm exec tsc -b`. Expected: clean.

- [ ] **Step 8: Commit.** `web: My loans as cards, with what each loan owes, holds and needs next`.

**Rulings carried by this task:**
- **Every card carries its loan line,** "<principal> against <collateral>, at <APR> for <days>.". The canvas shows it on the desktop waiting card only. It names a loan the same way in every state, which the demo uses to pick a loan.
- **The totals are desktop-only,** as spec 6.3 says. The phone canvas draws none.
