# Redesign final test: what to fix

Branch `v2/redesign` at `0bbd0d4`. Found on 2026-12-08 by testing the landing page and the dev
fixture pages (`/dev/lend/:screen`, `/dev/borrow/:screen`) in a browser at 375 px and 1280 px, in
light and dark. The fixtures render the real view components on fixed sample data, with no wallet
and no indexer. The real `/lend` and `/borrow` pages were not tested: see "Still to test".

At this commit `pnpm test` (531 tests), `tsc -b`, `eslint .` and the wasm crate's Rust tests (82)
pass. Keep them passing, and commit each fix on its own.

## 1. The lender's tables hide their actions on a phone

**Where:** `web/src/areas/lend/LedgerTable.tsx`, used by `ProposalsView.tsx` and `LoanBookView.tsx`.

**What happens at 375 px:**

- Proposals: the table is 1,026 px wide inside a 343 px box with `overflow-x: auto`. Of its
  columns (Borrower, Principal, Collateral, Per L-BTC, APR, Term, Your terms, Action) only
  Borrower and Principal show.
- Loan book: 1,060 px inside 343 px. Of Borrower, Lent, Repaid, Collateral, Claimable, Status,
  Action, only Borrower and Lent show.
- Review, Liquidate, Claim repayment and Messages sit about 700 px to the right, and nothing on
  screen says the box scrolls. The box is not focusable and has no label; its buttons are still
  reachable with Tab.

**Expected:** at phone width a lender sees each row's status and its action without scrolling
sideways.

**Proposed fix:** below the `sm` breakpoint, render each row as a stacked card: the borrower's key
and when it arrived on top, the figures as label and value pairs, the "Your terms" badges or the
Status, and the action button full width at the bottom. Keep the table from `sm` up. If the column
definitions carry a label per cell, one change in `LedgerTable` covers both screens.

**Check:** `pnpm exec tsx scripts/screens.ts /dev/lend/proposals /dev/lend/loans`; in the 390 px
screenshots every row's action button is inside the window, and the script reports no small
targets and no sideways scroll.

## 2. On a phone the landing hero shows the principal sharp, above "What everyone else sees"

**Where:** `web/src/pages/Landing/components/LandingHero.tsx`, the `aria-hidden` layer of large
figures (`-top-10 … text-[88px]`, then `sm:top-1/2 sm:-translate-y-1/2 sm:text-[168px]`).

**What happens at 375 px:** the first figure, "5,000 USDt", spans y 560 to 644; the outsider card
(`glass`) starts at y 600. The top 40 px of the number show unblurred just above the card whose
point is that outsiders see nothing. Desktop is fine: there the figures sit behind the cards and
the glass frosts them.

**Expected:** on a phone no part of the figures shows outside the frosting of the outsider card.

**Proposed fix:** below `sm`, start the figures at or below the card's top edge (for example
`top-6` instead of `-top-10`), or clip the layer to the outsider card. Leave `sm` and up as it is.

**Check:** at 320, 375 and 768 px, the figure's `getBoundingClientRect().top` is at least the
outsider card's top, and a screenshot shows no sharp digits outside the card.

## 3. The same amount is written two ways

Two rules format asset amounts:

- **Exact, at least two decimals:** `amountText(units, decimals, 2)` in
  `web/src/areas/borrow/proposalForm.ts`. Used by the borrower's loan cards (`repayCoins` in
  `web/src/areas/borrow/loanCard.ts`) and by Propose's repayment line: "12,795.90 USDt",
  "5,086.30136987 USDt".
- **Exact, trailing zeros dropped:** `formatAmount` and `groupDecimalText`
  (`web/src/utils/format.ts`, `web/src/utils/decimalText.ts`, `web/src/hooks/useFormatAmount.ts`).
  Used by Repay, the lender's Review and the Loan book: "12,795.9 USDt", "5,086.3 USDt".

So one debt reads "12,795.90 USDt still owed" on My loans and "12,795.9 USDt" on its Repay page.

**Expected:** one rule for every amount, in both areas.

**Proposed rule** (Yevhen may change it): never round an amount someone pays, receives or locks.
For the principal asset, a whole amount has no decimals and any other amount has at least two:
"5,000", "12,795.90", "5,086.30136987". For the collateral asset in L-BTC, drop trailing zeros: "0.085",
"0.22587053"; in sats, whole sats grouped: "8,500,000 tLsats" (see item 5). This matches the design canvas. Put it in one helper in `web/src/utils/format.ts`,
make the call sites above use it, and pin it with unit tests on those five examples.

**Also: the Per L-BTC rate.** `maxPrincipalPerCollateralToDisplay` (shown through
`web/src/areas/lend/proposalRows.ts` and `web/src/areas/lend/review/termRows.ts`) prints a derived
rate with eight decimals: "58,823.52941176 USDt". It is not an amount anyone pays. Show it with two
decimals, rounded up, so the rate never looks safer for the lender than it is. The "Within" /
"outside your terms" badges must keep comparing the exact value; only the text changes.

## 4. The Review fixture's repayment disagrees with the wasm

The lender's Review fixture shows a repayment of "5,086.3 USDt" and "86.3 USDt of interest" for
5,000 USDt at 7 % over 90 days. The wasm gives 5,086.30136987 and 86.30136987 for the same loan,
and the borrower's Propose fixture shows those. The Review fixture's figures are fixed sample
values in `web/src/pages/Components/lender/fixtures.ts`. Set them to the exact units, or compute
them with the wasm as the Propose fixture does, so screenshots of both sides agree. Low priority:
it affects only the fixture, not the app.

## 5. The borrower's screens and the lender's Profile ignore the sats setting

The wallet menu has a "Balance unit" switch, L-BTC or tLsats (Lsats on Liquid), kept in
localStorage under `simplicity-lending:policy-asset-denomination:v1`
(`web/src/providers/assetDenomination/`, switch in `web/src/components/WalletButton.tsx`).

**Follow it:** the top bars' balances (`web/src/areas/WalletSummary.tsx`), the lender's Proposals,
Review and Loan book, and the borrower's Repay, all through `useAmountFormat`
(`web/src/areas/amountFormat.ts`).

**Ignore it, always L-BTC:** Choose a lender, Propose (its figures and the "You lock" field), My
loans, and the lender's Profile and terms. `proposalForm.ts`, `loanCard.ts`,
`ChooseLenderView.tsx`, `ProfileView.tsx` and `privateLending/lenderTerms.ts` write
`pair.collateral.symbol` and `.decimals` directly, and none of `ChooseLenderPage`, `ProposalPage`,
`MyLoansPage` or `ProfilePage` reads the setting. So in sats mode, going by the code, Propose's top
bar would show the balance in tLsats while the form below asks for collateral in L-BTC.

**Expected:** every collateral amount on every screen follows the setting, inputs included. In
sats mode "You lock" takes whole sats (`parsePolicyAssetInput` and `formatPolicyAssetInputValue`
in `web/src/utils/policyAssetDenomination.ts` already do this), and its hint ("At least … for this
amount") uses the same unit. Rates stay per 1 L-BTC in both modes, since a rate per sat means
nothing: "Per L-BTC" and "Most principal per 1 L-BTC" keep their labels, and asset names in text
such as "Terms for L-BTC collateral" stay.

**Fixtures:** `FIXTURE_FMT` in `web/src/pages/Components/lender/fixtures.ts` hard-codes L-BTC, and
the borrower fixtures don't read the setting either, so no fixture can show this today. Make them
follow the setting, then check every screen in both units.

**Check:** unit tests for the borrower's pure rules (`proposalForm`, `loanCard`) with an
`AmountFormat` in sats mode, and in sats mode no screen's text has an amount followed by "L-BTC".

## Not bugs: don't chase these

- **The 500s on `/api/private/directory` and `/api/events`** come from the dev server's proxy:
  `web/.env.local` points `API_PROXY_TARGET` at `http://127.0.0.1:8000`, and no indexer was
  running there.
- **On `/dev/borrow/propose` a valid lk1 key other than the two the fixture knows shows as
  invalid.** The fixture's `fixtureKeyView` is a stub. The real page uses `useKeyCheck` with the
  wasm.
- **Some accessibility-tree readers show the Propose labels as "Paste the key gave you".** The
  labels are fine: the lender's name is inside a `<bdi>`, which browsers include in the
  accessible name.

## Still to test, on the real pages

These need the indexer running and a connected test wallet. Never print a seed phrase in a log,
a test failure or a commit.

- The lender header and Profile show the connected wallet's short lk1 key.
- The borrower's lender list links to `/borrow/lk1…`.
- An old `/borrow/<64 hex>` link redirects to `/borrow/lk1…`.
- `/borrow/nope` returns to the list with "That isn't a valid lending key. Choose a lender below."
- The real key check on Propose, with the wasm: match, empty with the warning, a different key,
  an invalid key, and the pasted-key path.
- With the indexer stopped, both areas say clearly that the directory and the loans couldn't be
  loaded, rather than loading forever.
