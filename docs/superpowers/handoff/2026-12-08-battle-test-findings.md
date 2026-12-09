# Battle test on Liquid testnet: findings

Run on 2026-12-08 against the Compose stack at `http://localhost:8080` (build of `2288df1`), with the
e2e lender wallet on `localhost:8080` and the e2e borrower wallet on `127.0.0.1:8080`. Steps refer
to `docs/superpowers/manual/2026-12-08-redesign-battle-test.md`. Most important first within each
section. Commit each fix on its own. F1 is a feature with its own design and plan; do it first,
as it unblocks battle test step D9.

## Status (2026-12-09)

All findings are fixed on `v2/redesign` (one commit each unless noted), with the web suite at 743
tests, `tsc` and `eslint` clean, and `cargo test -p lending-indexer` passing. F1, F3, F11 and the
signing change in F7 were each reviewed on their own; the branch had a whole-branch review, whose one
Important finding (a failed asset-registry fetch kept for the page's life) is fixed in `18beacd`.

| Finding | Commits | Left for a live check |
| ------- | ------- | --------------------- |
| F1 Split coins | `8bdb651`, `b7d1bd0`, `5130ca6`, `00b431d`, `f8b0226` | D9: split from Propose's notice, then proposal C; Jade if at hand. Mark fixed with the split's txid. |
| D1 stamp over LENDING | `f61c52b` | |
| D2 theme icon centred | `083f642` | |
| D3 one app width (1,440 px) | `e82e1b8` | The lender's bar is one row from 1,280 px; below that it wraps as designed. |
| F2 the APR the amounts make | `c84a1a8` | |
| F3 balances after a send | `a1a8205`, `532a8dc` | After a send: the change counts at once with "Confirming", and the card moves on at the confirming block. |
| F4 Claim repayment names its amount | `ad6e1c6` | |
| F5 "Loan" and the collateral held now | `fa8b5c8` | Claim repayment shows 0 held, "The full repayment released all …". |
| F6 a borrower's directory name | `63e9c1d` | |
| F7 404s in the console | `b93d76c`, `06f6f41`, `18beacd` | Sign once with a seed wallet: no request to the asset registry. Jade on testnet still makes one batch a session (needs LWK). |
| F8 what the wallet holds | `1646291` | |
| F9 "No other lender" | `c6797b2` | |
| F10 whitespace inside a key | `6a60578` | |
| F11 names refuse bidi and zero-width characters | `0e567c1` | Needs the API image rebuilt with the web image. |
| F12 small copy points | `3861d76`, `ed749af` | |
| F13 overdue borrower card | `a1d2f9a` | |

## Design (from Yevhen)

### D1. The CONFIDENTIAL stamp should sit over LENDING, as in logo E

**Where:** `web/src/components/brand/Logo.tsx`, used by `LandingHeader.tsx`, `LenderTopBar.tsx`
and `BorrowerTopBar.tsx`.

**Now:** the stamp sits beside the wordmark (`inline-flex`, `gap: 10`, rotated −6°). That is the
canvas's small "In a top bar" variant.

**Expected:** logo E's main lockup (canvas page Logo, board `Logo-E`): the frosted stamp over the
wordmark's top-right corner, tilted −8°, its frosting blurring the letters under it. On the board,
against a 104 px LENDING, the stamp is 270 × 83 px at `right: −112px; top: −40px`; at a 26 px
top-bar wordmark that scales to about 68 × 21 px at `right: −28px; top: −10px`.
`web/src/components/brand/LogoLockup.tsx` already draws this arrangement (only the dev components
page uses it): reuse it in the three headers without the tagline.

**Check:** the stamp overlaps the "NG" of LENDING in all three headers, light and dark, at 375 and
1280 px; it doesn't collide with "Lender console" or "Borrow" next to it, and the header's height
leaves room for the part that rises above the wordmark.

### D2. The theme button's icon is off-centre

**Where:** `web/src/components/ThemeSwitch.tsx`, the `Dropdown.Trigger`.

**Now:** the button is a 44 × 44 px circle but its 20 px icon's centre is 14 px left of the
button's centre, and the icon's left edge is 2 px outside the circle. Cause: HeroUI's
`dropdown__trigger` class sets `display: block`, which overrides the button's flex layout, so
`justify-content: center` does nothing; the icon-only button's `margin: 4px -2px` on the icon pulls
it 2 px further left.

**Expected:** the icon is centred in the circle.

**Fix:** add `inline-flex items-center justify-center` to the trigger's `className` (and drop the
icon's negative margin if it still shows). No other dropdown trigger is affected: the wallet
button's text centres on its own.

**Check:** in the landing header and both top bars, the icon's bounding-box centre is within 0.5 px
of the button's.

### D3. The lender's top bar wraps onto two rows on a desktop

**Where:** `web/src/areas/lend/LenderTopBar.tsx` (`max-w-[1240px]`), with the page widths in
`LenderLayout.tsx` (1240), `BorrowerLayout.tsx` and `BorrowerTopBar.tsx` (1200), and each landing
section (1200).

**Now:** the bar is capped at 1,240 px with 32 px padding a side, so its content gets 1,176 px. Its
two groups need 1,228 px: the logo, "Lender console" and the tabs (718 px), the directory name and
key, balances, wallet and theme (494 px), and a 16 px gap. So it wraps at every window width, even
at 1,475 px. A longer directory name (up to 64 characters) needs more. The borrower's bar fits on
one row (1,033 of 1,136 px).

**Expected (Yevhen):** a wider app, so the bar is one row on a desktop.

**Fix:** define the page width once (a Tailwind theme value such as `--container-app: 1440px`, used
as `max-w-app`) and use it for every header, main and footer in both areas and for the landing
sections, instead of the five hard-coded values. In the lender's bar, also let the name shrink:
truncate the directory name with an ellipsis (full name in `title`) so a long name cannot wrap
the bar again. Below the width where it fits, wrapping stays as designed (on a phone the tabs take
their own row).

**Check:** the lender's bar is one row at 1,280, 1,440 and 1,920 px with a 64-character name; the
borrower's bar and the landing header still line up with their pages' content.

## Found by the run

### F1. A wallet can run out of coins to propose with, and the app can't fix it

**Where:** Propose (`web/src/areas/borrow/ProposeView.tsx`); the rule comes from the creation
transaction (`web/src/privateLending/flows/creation.ts`).

**Now:** "A proposal needs at least 3 confirmed tL-BTC coins: two issue its tokens, one for you and
one for the lender, and the others pay the collateral and the fee. Your wallet has 2. Send part of
your balance to your own address to split it." The app has no way to send to your own address.
The borrower's transactions kept merging coins: after proposal A, a cancel and a receive it had 2
and could not send proposal D; an installment's released collateral made a third coin, and
repaying A merged it back to 2, which blocked proposal C (D9). A wallet funded once by a faucet
holds one coin and can never propose.

**Expected:** a demo user can always propose with the balance they have.

**Decided (Yevhen, 2026-12-08): a "Split coins" action**, from Propose's notice and the wallet
menu: one signed transaction into four small coins and the rest, all to the wallet's own
addresses. Build it from the approved design
`docs/superpowers/specs/2026-12-08-split-coins-design.md` and its plan
`docs/superpowers/plans/2026-12-08-split-coins.md` (four tasks; the last is a live check on
testnet). Fewer inputs is not an option: Liquid allows one issuance per input, and a proposal
issues three assets.

### F2. The APR a borrower types is not the APR of the loan they send

**Where:** Propose's summary (`web/src/areas/borrow/proposalForm.ts`).

**Now:** interest rounds up to the principal's smallest unit (0.001 TEST), and every screen after
sending shows the rate counted from the amounts. Typed 5 %: 2 TEST for 7 days became "5.21 %"; 1
TEST for 1 day became "36.5 %" on the borrower's card and in the lender's Proposals and Review. The
form showed only "You repay 1.001 TEST".

**Expected:** the borrower sees the rate they are agreeing to before they sign.

**Fix:** in the summary, write the resulting rate when it differs from the typed one: "That's
0.001 TEST of interest: 36.5 % a year, because interest rounds up to 0.001 TEST." Consider a
warning when it is far above the typed rate.

### F3. Balances and cards lag a minute or two behind each confirmed transaction

**Now:** after each send the top bar leaves out the transaction's change until the next wallet
refresh after it confirms: the borrower read "0 tL-BTC" for 1 to 2 minutes while holding
0.0019, and the lender read 4.704 TEST while holding 7.604. Cards keep "Your transaction waits for
its confirmation." for the same while after the block, and loan A's card had no "Repay" button
until it cleared. Balances were exact once refreshed (each fee checked).

**Expected:** a balance that is never far wrong. Count the wallet's own unconfirmed change, or
mark the balance as updating while a sent transaction is unconfirmed, and refresh the wallet as
soon as the indexer reports the block that confirms it.

### F4. Claiming a repayment doesn't say how much before you sign

**Where:** the lender's "Claim repayment" dialog.

**Now:** before signing it shows the loan's full repayment (2.002 TEST) and a button "Claim
repayment"; only after sending does it show "You claim now 1.002 TEST" (1 TEST had been claimed as
an installment). "Claim 1 TEST" for installments names its amount.

**Expected:** "You claim now" before signing, and the amount on the button: "Claim 1.002 TEST".

### F5. The lender's claim dialogs still say "Offer"

**Now:** "Claim 1 TEST" and "Claim repayment" label the loan "Offer 480ea1…f1afd7", and show its
collateral at creation (0.0001 tL-BTC) rather than what it holds now (0.00005005). Use "Loan" and
show what the loan holds.

### F6. Review says "Borrowers don't publish a name" right under one

**Now:** "Listed in the directory as Yevhen." then "Borrowers don't publish a name. This key is
everything the app knows about them". When the borrower's key has a directory entry, say instead
that the name was chosen by whoever owns the key and isn't checked.

### F7. Hundreds of 404s in the console

**Now:** about 95 "Failed to load resource: 404" errors in the lender's tab and 185 in the
borrower's over the run; none on a fresh reload, and the network log had dropped them before they
could be attributed. Likely status polling of just-broadcast transactions or the first wallet
sync. Find them; a 404 the app expects should not reach the console.

### F8. Locking more than the wallet holds disables sending without saying why

**Where:** Propose (`web/src/areas/borrow/ProposeView.tsx`, `proposalForm.ts`).

**Now:** with "You lock" at 1 tL-BTC and 0.0020214 tL-BTC in the wallet, "Lock collateral and
send" is disabled; the field shows only its usual hint ("At least 0.00001 tL-BTC for this amount")
and nothing near the button explains it.

**Expected:** a message at "You lock" naming what the wallet holds, such as "Your wallet holds
0.0020214 tL-BTC", in the chosen unit, counting what the fee needs if that is part of the rule.

### F9. "No lenders yet" when the only entry is your own

**Where:** Choose a lender's empty state.

**Now:** the borrower wallet has its own entry in the directory ("Yevhen", from the October run).
The list rightly hides it, but says "No lender has published terms for TEST against tL-BTC yet."

**Expected:** when entries were hidden because they are your own, say so: "No other lender has
published terms for TEST against tL-BTC yet."

### F10. A key with a space or line break inside is refused

**Where:** "Have a key from your lender?" and Propose's key field (`privateLending/keyText.ts`).

**Now:** a key copied across a line wrap, with a space inside, is "not a valid lending key". Spaces
around it are trimmed.

**Expected:** drop all whitespace before decoding; the bech32m checksum still catches a wrong
character.

### F11. Directory names accept bidi controls and zero-width characters

**Now:** a name with U+202E shows "evil" as "live"; one with U+200B shows "Battle​Test" as
"BattleTest". `<bdi>` keeps them from reordering the key or the layout around the name (checked),
and HTML in a name renders as text (checked: no element, no script).

**Expected:** names are not verified by design, so this is hardening: refuse or strip U+202A–U+202E,
U+2066–U+2069 and zero-width characters in the name rule, in the app and in the API.

### F12. Small copy points

- Clearing the lender's name disables "Sign and publish" without a message at the field.
- One word for the APR floor: the lender's field is "Lowest APR", its error says "Enter the
  minimum APR…", and the borrower reads "The lender's least APR is 5 %." Use "lowest" throughout.
- One error for too many decimals: Repay says "TEST has 3 decimals", the other fields "Enter an
  amount with at most 3 decimals."
- Block numbers: dialogs write "#2749742", pages "block 2,749,742". Group them everywhere.
- Transaction progress is in Title Case ("Constructing Transaction", "Transaction Pending…",
  "Processing Transaction…"); the rest of the app uses sentence case.
- On a phone the lender's "collateral held" figure breaks inside the unit ("0.00002 tL-" / "BTC"):
  keep a unit on one line (`white-space: nowrap` on the unit, or U+2011 in "tL‑BTC").

### F13. A borrower isn't told the term is over until the collateral is gone

**Where:** the borrower's loan card (`web/src/areas/borrow/loanCard.ts`).

**Now (2026-12-09):** loan D passed its expiry block (2,741,116) about 50 minutes before the lender
liquidated it. All that time the borrower's card read "Repay 1.001 TEST by 9 December 2026.", the
same as before the term ended: nothing said it was overdue, and on the day itself "by 9 December"
reads as hours still left.

**Expected:** past the expiry block, the card says the term is over and the lender can take the
collateral at any time ("Overdue: Battle Test Capital can take the collateral now."). On the last
day, give the end as a time as well as a date.

## Questions for Yevhen, not bugs

- A lender can publish a lowest APR of 0 % and of 100,000 %; neither is refused. **Answered
  (2026-12-09):** no limit; both are fine.
- The landing page's example loan is in USDt while the testnet app lends TEST. **Answered
  (2026-12-09):** keep USDt.
- F11 refuses exactly the listed characters. Still allowed, and invisible: the joiners U+200C and
  U+200D (Persian and emoji need them), the direction marks U+200E, U+200F and U+061C, U+2061–U+2064
  and U+00AD. A joiner can still hide a character ("Battle\u200DTest" shows as "BattleTest") and a
  leading U+200F can swap the order of words ("1 Acme" as "Acme 1"); none can reverse letters, and
  names are not unique anyway. Refuse the direction marks too?

## Results

**Passed:** A1 landing at four widths (the hero fix is in); B1 short key, Copy key (61
characters) and Copy link; B2 every publish rule; B3 publish, shown to the borrower; B4 odd names
render as text, isolated; B5 remove and publish again; C1 the directory and its
`/borrow/lk1…?from=directory` link; C2 the paste box (own key, changed character, empty,
uppercase, spaces around, 64-hex); C3 the hex redirect and `/borrow/nope`; C4 the four key-check
states on the real wasm; C5 every proposal limit (but F8); C6 tL-BTC ↔ tLsats mid-form; C7 the
message byte limit in Ukrainian and emoji (2,915 bytes); C8 the summary and the outsider view
(blurred, `aria-hidden`, "hidden" for screen readers); D1 to D8 the whole of loan A (propose with
a message, review, accept with a reply, receive, a 1 TEST installment releasing exactly its share
of collateral, its claim, repayment of the rest, claim of the repayment) and the cancelled
proposal B, with both sides agreeing to the last digit and every fee accounted for; D10 first
half: no "Liquidate" before expiry; E2 no tL-BTC amount on any real screen in tLsats, rates stay
per 1 tL-BTC; E3 the lender's loan book as cards on a phone, every action on screen; E6 the public
API carries no amount, asset, rate, term or message (only txids, nonces, view tags, an encrypted
lender key, role-token ids, status and heights), no URL holds one, and the browser talks only to
the local API, Esplora and Waterfalls; E7 no app error or React warning (but F7).

**Blocked:** D9 (proposal C by pasted key with no published terms) by F1. The pasted-key page
itself renders and explains "No terms published" correctly.

**D10 second half, 2026-12-09, passed:** at block 2,741,168 the lender's Loan book showed loan D
"Overdue by 53 min" with "Liquidate"; the liquidation confirmed at 2,741,171; the borrower's card
then read "Collateral taken: The term ended before the loan was repaid: the lender took the
collateral." and still offered "Receive 1 TEST", which worked after the liquidation (October R14).
Both sides agree: the lender's Loan book shows D "Liquidated" and A "Claimed", no active loan; the
lender's tL-BTC rose by the 0.00002 collateral less a 122-sat fee, the borrower's TEST by 1 (fee
66 sats). See F13 for what the borrower saw between expiry and liquidation.

**Still to run:** D11; E4 (reload, back and forward, two tabs, reconnect during a flow); E5 (needs
the API stopped mid-session); D9, now that F1 is built (`f8b0226`, deployed 2026-12-08).

**Transactions** (Liquid testnet):

| Step | Transaction | Block |
| ---- | ----------- | ----- |
| A proposed (2 TEST, 7 days) | `480ea17a489714ad7650349e9badf2d72e2323a8330d0cface582a40a1f1afd7` | 2,739,604 |
| A accepted, with a reply | `29dfecd2555d922e917dd2754cd2113d8993ebfc2aa72682af6b76c7b5b71473` | 2,739,607 |
| A received | `89b21c877b0e78bc69b0de72c5f4aa080c1f5c1b277aa63ae32d8eccbdb23b93` | 2,739,610 |
| A installment (1 TEST) | `5781490d79cab0a894bbd65c75562c761f1a7c80e9548d53693540db99ef578e` | 2,739,615 |
| A installment claimed | `abbb3fc86b6fb1ea50bf8ab87dcf61166aab060fba65e75920d56af73c0f6111` | 2,739,619 |
| A repaid (1.002 TEST) | `0dea78232c873893d7faf6762336f0a70a2bbc5ad3ed1e972adea929bf84d7e4` | 2,739,620 |
| A repayment claimed | `799fb3eeab9dc42df547e41aa5a0c989e915249fb99b6907df9b687f2b4afb65` | 2,739,622 |
| B proposed (1 TEST, 1 day) | `290ca816c8bb669779e0aee863ad4e3f39877d0ef827e2d3eeed1eb6a65a50e1` | 2,739,608 |
| B cancelled | `a18c0bc595c63d395f5d05d90995e853811a6e74a61068f668289bfd0a8cdf92` | 2,739,612 |
| D proposed (1 TEST, 1 day) | `fae5aa8db8699e05632b42931ed800e1ac21f078f33e775e8961799552e84680` | 2,739,618 |
| D accepted, expires at 2,741,116 | `cf3f6cbdd9f2ae86aa4e8eabda23bec934e6bbe769e4d8f92fef17d5a9f4e3dc` | 2,739,619 |
| D liquidated | `d2378be9da93f7e2232a159b8d22b03996cd7c25e00b29ec0091cda4a143848c` | 2,741,171 |
| D's principal received after liquidation | `18ba18bca571d302b1ae74cb3f65568f074cf7d0a2e9360932a77b2ea2c855b7` | 2,741,173 |
