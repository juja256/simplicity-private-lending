# Confidential Lending redesign: design

- **Date:** 2 December 2026
- **Branch:** `v2/redesign`, from `v2/manual-check-fixes` (`78c27ad`)
- **Status:** draft for approval
- **Mockups:** the Claude Design canvas "Confidential Lending design"
  (https://claude.ai/artifact/JUhjn5SztsAcrMnRH2gEpL). Its pages Landing, Lender console,
  Borrower app and Components are the approved Option B ("Frosted"); the Directions page keeps
  Options A and C for the record.

## 1. Intent

The web app's look, landing page and much of its copy are inherited from Blockstream's
simplicity-lending, a public lending market. This fork is something else: **Confidential
Lending**, where a borrower borrows from an institutional lender (a bank, a fund) and the loan's
terms stay between the two of them. The UI should say that, show it, and make the one step that
protects it (checking the lender's key) hard to skip.

It is a demo that both audiences open: borrowers deciding whether to borrow, and institutions
deciding whether to lend. Success means:

- a visitor understands from the landing page, in a minute, what is hidden on-chain and what is
  not;
- a lender finds a console that looks and works like a professional tool;
- a borrower can propose, repay and recover collateral on a phone or a desktop browser, and does
  not send a proposal to a key they have not checked without being told what that risks.

## 2. Goals, non-goals, anti-goals

**Goals**

1. A new identity: the name Confidential Lending and the Option B visual system (section 5.1).
2. A new landing page for both audiences (section 6.1).
3. A redesigned lender console: top bar, Proposals, a Review page, Loan book, Profile and terms.
4. A redesigned borrower app that works on phones **and** desktop browsers.
5. Privacy made visible: every group of hidden figures carries a Private mark, every public fact
   a Public mark, and a few places show what an outsider sees.
6. The lending key shown and exchanged as an `lk1…` string (bech32m of the x-only key), checked
   by paste-and-match; the 64-bit fingerprint removed.
7. A borrower may propose to a key they paste, with or without a directory entry.
8. A dark theme alongside the light one (section 5.1), following the system setting by default.
9. A new logo, the frosted stamp, keeping the current one's structure (section 5.7).

**Non-goals**

- Any change to the contracts, the on-chain formats, the indexer's API or the directory's wire
  format. The key change is a change of text encoding in the browser and the wasm; the directory
  keeps storing and serving x-only keys as hex.
- New lending features beyond what the app does today, apart from those listed in goals 6 and 7
  and the lender's "Copy link to propose to you" (section 6.3).
- Mainnet.

**Anti-goals** (failure even if everything works)

- Copy that promises more than the protocol does: anonymity, unlinkability, "nobody knows you
  borrowed", "invisible", "untraceable". Claims follow section 5.5.
- Any third-party request the app did not make before, in particular fonts from Google: an app
  about confidentiality must not tell another company who opens it.
- A shortened key used to verify anything.
- Lost keyboard or screen-reader access in dialogs, menus and forms.
- A flow that worked before the redesign and does not after (propose, cancel, accept, receive,
  repay in installments or in full, claim, claim repayment, liquidate, messages).

## 3. Constraints

- **Stack, kept:** React 19, React Router 7, HeroUI v3 (built on React Aria), Tailwind v4,
  react-hook-form with zod, TanStack Query, the private-lending wasm crate, LWK's wasm. Routes,
  hooks and the lending logic in `src/privateLending` keep their behaviour.
- **Privacy claims** must match the table in `docs/docs/private-loans/protocol.md`.
- **Assets:** the build is for the pair it is configured with (tL-BTC and TEST on testnet). The
  mockups show L-BTC and USDt with made-up figures; the app shows what the configuration says.
- **Selectors:** `scripts/demo/demo.spec.ts` and the e2e stages find elements by role and text
  (86 `getBy…` calls). Renamed labels need the same rename there.
- **Where testing can run** (section 8): unit tests, typecheck and lint in the sandbox shell on
  the owner's machine; Rust tests in the cloud workspace; the running app only on the owner's own
  localhost stack, driven through the desktop app's built-in browser. No environment available to
  the builder can build wasm, reach Liquid testnet or run Docker; the owner rebuilds the wasm.

## 4. Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Keep HeroUI; replace the tokens and fonts; build the app's own components (section 5.2) on HeroUI primitives; rework every screen to the canvas. | HeroUI's defaults must be overridden in places; in exchange its dialogs, drawers, tooltips and tabs keep their accessibility. |
| B | Replace HeroUI with an own kit on Tailwind and React Aria. | Full control and one dependency less, but HeroUI v3 is React Aria already: a rewrite of 39 files for little gain and a real risk of focus and dialog regressions. |
| C | Restyle only: tokens, fonts, copy; keep today's layouts. | Fastest, but delivers none of the new screens: no Review page, key check, pasted-key path or new landing. |

The owner picked A. The `lk1` key change is done first and separately (section 9), because the new
screens build on it.

## 5. The design

### 5.1 Visual system ("Frosted")

**Colour** (contrast checked against its usual background):

| Token | Hex | Use |
|---|---|---|
| ground | `#E6EDF3` | page background |
| surface | `#FFFFFF` | panels, cards, top bars |
| surface-quiet | `#F3F6F9` | inner wells, quiet buttons, neutral pills |
| night | `#0F2233` | text; dark panels (key check, key on Profile) |
| ink-body | `#2C3F50` | body copy |
| muted | `#475A6B` | labels, notes (≥ 4.5:1 on ground and surface) |
| line | `#C5D2DD` | borders, dashed notices, disabled fill |
| private | `#2450D6` | Private marks, primary buttons, progress |
| private-tint / private-text | `#E3EAFB` / `#1B3FA8` | "within terms", "ready to receive", secondary buttons |
| public / public-text | `#F6E7C8` / `#6E4700` | Public marks |
| warning / warning-text | `#FDE6CF` / `#8A3B00` (dark text `#6B2E00`) | outside terms, overdue, key warnings, Liquidate |
| on-night accent | `#A9C2FF` | success text on night panels |

Private and public differ in lightness as well as hue (cobalt against sand), so the distinction
survives colour blindness. HeroUI's theme variables map onto these: accent = private,
background = ground, surface = surface, foreground = night, warning and danger = warning.

**Dark theme.** The same roles, on a deep navy ground (contrast measured, WCAG 2 ratio, against
the background each is used on):

| Token | Hex | Contrast |
|---|---|---|
| ground | `#0F1C2A` | text `#E8EFF6` 14.8:1 |
| surface | `#172A3D` | body `#C3D1DE` 9.4:1, muted `#93A6BA` 5.9:1 |
| surface-quiet | `#1E3349` | muted 5.2:1 |
| night panel | `#12244A` (a deep cobalt, so key panels still stand out) | `#AFC0D1` 8.2:1 |
| line / divider | `#2C445E` / `#22384F` | |
| private | `#2450D6` fill with white 6.6:1; as text `#8FB0FF` 6.8:1 on surface | |
| private-tint / text | `#1C2F5C` / `#A9C2FF` | 7.4:1 |
| public / text | `#3A2E14` / `#F3D48A` | 9.2:1 |
| warning / text | `#3D2210` / `#FFB27A` (strong `#FFD2B0`) | 8.3:1 |
| glass | `rgba(23,42,61,0.55)` with the same blur | |

The theme follows `prefers-color-scheme`. A switch in each top bar (System, Light, Dark) overrides
it, remembered in this browser only. Both themes are one set of CSS variables, so components do
not branch on the theme. The light theme's pairs measure 6.0–7.5:1 the same way (muted on ground
6.0:1, public text 6.7:1, private-tint text 7.5:1, warning text 6.4:1).

**Type**, bundled with the app through `@fontsource` packages, as Inter is today:

| Role | Face | Sizes |
|---|---|---|
| Display, titles, key figures | Bricolage Grotesque 600/700 | 76 (landing hero), 44–48 (page titles on desktop), 34 (phone titles), 22–30 (sections, figures) |
| Text | Hanken Grotesk 400/500/600 | 17 reading, 15 interface, 13 notes |
| Keys | JetBrains Mono 400/500 | 12–20 |

Numbers use tabular figures. Display sizes take negative letter-spacing (−0.02 to −0.035 em).

**Shape:** panels 24 px radius, inner wells 16–18 px, pills and buttons fully rounded, inputs 16 px.
One shadow, for the summary or action panel beside a form. No gradients as decoration.

**Glass:** a translucent white panel with `backdrop-filter: blur(22px)` is used only where the
design shows what outsiders see (the landing's two views, "What everyone else sees"). Blurred
figures are `aria-hidden`, with the visible label saying what they are.

### 5.2 Shared components

Built once in `src/components/`, used everywhere (see the canvas's Components page):

- **PrivacyTag** `kind: 'private' | 'public'`, with a label ("Private", "Only you and Acme",
  "Public"). One per group of figures, never one per number.
- **LendingKey** in two forms: *short* (`lk1z62a3…dwenk`: the prefix and 5 characters, an
  ellipsis, the last 5) with a copy button that copies the full key, for recognition only; and
  *full* (61 characters, wrapping anywhere) for Profile, Review and the key check.
- **KeyCheck**: the paste field and its four states (section 5.4).
- **StatusPill** in three tones: private-tint (good news), neutral, warning.
- **Figure**: label, value, optional note; used in the Review page and summaries.
- **TermsBar**: a lender's published terms in one line, with a Public tag.
- **OutsiderView**: the "What everyone else sees" panel.
- **Buttons**: primary (private), secondary (private-tint), quiet (surface-quiet), warning
  outline (Liquidate, Remove from directory), disabled (line fill). All at least 44 px high.

### 5.3 The lending key as `lk1…`

- **Encoding.** bech32m (BIP350) with the human-readable part `lk`, over the 32-byte x-only
  public key: `lk1` + 52 data characters + 6 checksum characters = 61 characters, lower case.
  One prefix for every network, because the same wallet has the same lending key everywhere. The
  prefix is unlike every Liquid address prefix, so a key cannot be mistaken for one.
- **Why x-only, not 33 bytes.** The key is normalized to even Y, so a compressed encoding would
  always start with `02`: a byte that carries nothing, and a `03…` form that would name the same
  identity under a second string. Everything already works on the x-only key (the directory, the
  offers, BIP340, the ECDH through the even-Y lift).
- **Decoding** accepts upper or lower case but not mixed, and refuses: another prefix, another
  length, a failed checksum, and 32 bytes that are not a valid x-only key.
- **The fingerprint goes.** `fingerprint()` and the `keyFingerprint` export in
  `crates/private-lending-wasm/src/keys.rs`, and the `KeyFingerprint` component, are replaced
  by an encode and a decode export and the LendingKey component.
- **Browser storage** keyed by the fingerprint (scan state, the opened-offer cache, sent
  messages) is keyed by the x-only key instead. Scan state and the cache rebuild by themselves
  with one rescan. The **sent-message records are migrated** for the wallet's own key, whose old
  fingerprint is known, because they cannot be rebuilt: an acceptance's or a full repayment's
  message is readable again only in the browser that sent it.
- **Routes:** `/borrow/:lenderKey` takes the `lk1` form; it also accepts the old 64-hex form
  and redirects it to `lk1`, so links already shared keep working.
- **Elsewhere:** the e2e `wallets` stage prints `lk1` keys; the README, the user guide and the
  protocol notes replace "fingerprint" with the key.

### 5.4 Checking a lender's key

A borrower reaches Propose in one of three ways.

1. **From the directory** ("Borrow from Acme Capital"). The page shows the directory's key in its
   short form and asks: "Paste the key Acme gave you". The field has four states:
   - *matches* the directory's key: sending is enabled;
   - *empty*: a warning ("Anyone can publish the name Acme Capital. If this isn't Acme's key,
     someone else will read your proposal and could accept it."), and a checkbox "Send to the
     directory's key anyway" that enables sending;
   - *a different valid key*: sending is blocked, with "Propose to the key you pasted instead",
     which opens path 2 with that key;
   - *not a valid key* (checksum or format): sending is blocked, and the message says a character
     is probably wrong.
2. **From a pasted key**, typed into "Have a key from your lender?" on Choose a lender. A valid
   key that is not the wallet's own is the only requirement. If the key has a verified directory entry, the page shows its name
   (as the name its owner chose) and applies its terms. If not, there is no name and no terms:
   the fields have no lender limits (the app-wide limits stay: collateral at most 2^44 base
   units, repayment at most 2^50 − 2), a notice says to use the figures agreed with the lender,
   and the lender's console shows the proposal as "No terms published".
3. **From a lender's link**, which Profile's "Copy link to propose to you" makes:
   `<origin>/borrow/lk1…`. It opens path 2, because the key comes from the lender's own channel,
   just like a pasted one.

### 5.5 What the copy may claim

Allowed, in these terms or plainer:

- Hidden on-chain (only the borrower and the lender can read it): the collateral, the principal
  and the repayment, their assets and amounts; the rate, which follows from them; each
  installment, what is still owed and the collateral released; the term (expiry), until a
  liquidation reveals it; private messages.
- Public: that a private loan was created and when; each later transaction of the loan
  (acceptance, installments, repayment, liquidation, cancellation); lenders' directory names, keys
  and published terms.
- "This is confidentiality of the terms, not anonymity."
- For lenders: "competitors see no amounts, assets or rates" in your book (not "no borrowers").

Not allowed: anonymity, unlinkability, "nobody knows", "invisible", "untraceable", or that the
lender a borrower uses cannot be identified.

### 5.6 Words for actions

One name per action, the same on the button, in the confirmation and in the result:
Lock collateral and send · Cancel and take collateral back · Accept and lend · Receive
<amount> · Repay / Pay <amount> · Claim <amount> · Claim repayment · Liquidate · Sign and
publish · Remove from directory · Copy key · Copy link to propose to you.

### 5.7 Logo

The owner chose **E, the frosted stamp** (canvas, Logo page). It keeps the current logo's
structure: a heavy uppercase **LENDING** wordmark, a mark at its top-right corner, and
**POWERED BY SIMPLICITY** in wide-tracked small caps beneath.

- **Wordmark:** Hanken Grotesk 900, uppercase, letter-spacing −0.035 em, line-height 0.86;
  night (`#0F2233`) on light, `#EEF3F8` on dark. Tagline: Hanken Grotesk 500, letter-spacing
  0.32 em, at about 16 % of the wordmark's size.
- **The stamp:** an SVG, 300 × 92 units. An outer rounded rectangle (stroke 5, radius 10) and an
  inner one (stroke 2, radius 5, inset 9); CONFIDENTIAL in Bricolage Grotesque 800 at 75 % width,
  fitted to 248 units. Ink is the private colour, `#2450D6` on light and `#8FB0FF` on dark, with
  an ink texture (an SVG turbulence mask) at large sizes only. Its centre is frosted glass
  (`rgba(255,255,255,0.45)` on light, `rgba(23,42,61,0.45)` on dark, blur 7 px), so the end of
  the word blurs where the stamp sits on it. It is tilted −8° and overlaps the word's top-right
  corner (about the last two letters).
- **Top-bar size:** the wordmark at 26 px with the stamp at about 92 px wide beside it, tilted −6°,
  no texture, no overlap. The placeholder marks in the canvas's top bars are replaced by this.
- **App icon and favicon:** a heavy "L" in the private colour inside a stamp frame (a rounded
  square with a private-colour border, and an inner border at large sizes), tilted −8°. At 16 px
  it becomes a private-colour square with a white "L", since a frame cannot be read there.
  Exported as SVG, `favicon.ico` (16, 32) and a 512 px PNG.
- **Social image:** the light lockup on the ground colour, the wordmark outlined to SVG paths so
  it renders without the font.
- The cyan ring in today's favicon is Simplicity's mark, not the app's, and is not reused.

## 6. Screens

The canvas holds each screen; this section records what each must do and anything the mockups do
not show.

### 6.1 Landing (`/`)

Header with the wordmark, anchors (What's hidden, How it works, Lenders, Docs) and a "Liquid
testnet demo" tag. Hero: "Borrow from an institution. Keep the numbers to yourselves.", the
sub-line, the two entrances side by side and equal (Borrow; Open the lender console), the loan's
figures large behind a frosted panel, and the two views of one loan (everyone else, blurred;
you and Acme, clear). Then: exactly what is hidden and what isn't (three columns, the third "Not
promised: anonymity"); How a loan runs (four numbered steps, since it is a sequence); If you
borrow / If you lend; footer. The landing page does not explain the key check: that belongs where
the decision is made (Propose, section 5.4) and in the docs. It appears only as a benefit in If
you lend: "Share your key or your link with clients: a lookalike can copy your name, not your
key." Fluid: every grid collapses to one column on a phone.

The page title, meta description, social image and favicon change with it: "Confidential
Lending", the stamp icon, and the logo lockup in place of the inherited image.

### 6.2 Lender console (`/lend/…`)

- **Shell.** A white top bar: wordmark "Lender console"; tabs Proposals (with a count), Loan
  book, Profile and terms; on the right the directory name, the short key, and the wallet's
  balance with the signer. On a phone the bar wraps; it is never a sidebar.
- **Proposals** (`/lend/proposals`). The book's figures in a row, tagged "Private to you"; the
  lender's own terms in a TermsBar (Public); the table of proposals (borrower's short key and
  when, principal, collateral, per L-BTC, APR, term, the terms badges, Review). The badges and
  their states (Within, one per broken term, No terms published, Your terms do not verify, Not
  checked) keep today's rules. The table scrolls sideways in its box on a phone.
- **Review** — **new route** `/lend/proposals/:offerTxid`, replacing the accept modal. Title
  "Lend <principal> for <term>", when it arrived and its creation block, "Opened and verified
  with your key". Left: the loan (six Figures), Against your terms (one per term, with yours),
  the borrower (full key, the note that borrowers publish no name, the message). Right: Accept
  (you lend, you have, due by block, private reply with its byte count, Accept and lend, the
  public note). Accepting outside the terms keeps today's warning. The transaction progress
  (signing, broadcast, confirmation) runs in that right-hand panel with the existing stepper.
- **Loan book** (`/lend/loans`). The figures row adds "ready to claim". Filters: Needs attention
  (overdue, claimable, due within 7 days), Active, Closed, All; sorted by urgency. Columns:
  borrower, lent (with the repayment), repaid (with what is owed), collateral (held, with what
  installments released), claimable, status, action (Liquidate in warning outline; Claim
  <amount>, Claim repayment in primary; otherwise Messages). "amount unknown" and "computing…"
  keep today's meaning.
- **Profile and terms** (`/lend/profile`). The full key on a night panel with Copy key and Copy
  link to propose to you; name and terms (Sign and publish, Published <when>); "How borrowers
  see you" (the lender card as the borrower app shows it); Remove from directory.

### 6.3 Borrower app (`/borrow/…`)

- **Shell.** Phone: the wordmark, then My loans or New loan, and the balance; a "Step n of 3"
  label above each title. Desktop (from about 1024 px): a white top bar like the console's, with
  the steps as tabs (1 Choose a lender, 2 Propose, 3 My loans) and the balance with the wallet
  type on the right; content up to 1440 px wide, the app's one width (`max-w-app`, since the
  battle test's D3).
- **Choose a lender** (`/borrow`). "Have a key from your lender?" (the paste field and Continue,
  path 2), then the directory (Public) as cards: name, short key, when published, the four terms,
  Borrow from <name>. A count of lenders hidden because their terms don't verify. Desktop: cards
  three across.
- **Propose** (`/borrow/:lenderKey`). Path 1 or 2 of section 5.4 at the top; then the four
  fields (You borrow, For, You lock, At APR) with their limits; the sentence "You repay … by …"
  with the interest and what happens to the collateral; What everyone else sees; the private
  message (2,915 bytes); Lock collateral and send; "Until <lender> accepts, you can cancel…".
  Desktop: the key check, the fields (two by two) and the message on the left; the summary,
  outsider view and send button in a panel on the right.
- **My loans** (`/borrow/loans`). Cards by state: waiting (Cancel and take collateral back),
  accepted (Receive <amount>, and the due date counted from creation, since the term does not
  restart on acceptance), active (still owed, a progress bar of what is repaid, collateral
  released and still locked, Repay, Messages with a count), repaid or liquidated (one line).
  Desktop: totals in a row, then two columns.
- **Repay** — **new route** `/borrow/loans/:offerTxid/repay`, replacing the repay modal. Paid so
  far, still owed, collateral released and left; the amount (starting at what is still owed, with
  "All I owe"); for an installment, the collateral it releases, the collateral left after it and
  what is still owed after it; the message (3,068 bytes); the public note; Pay <amount>; "Each
  installment is its own transaction…". Desktop: form left, the loan so far and the button right.

### 6.4 What stays a dialog

Cancel, Receive, Claim, Claim repayment, Liquidate, Messages and Remove from directory stay
dialogs (HeroUI Modal; a bottom Drawer on phones), restyled. Each keeps `PrivateTxShell` and the
transaction stepper.

### 6.5 States the canvas does not draw

Loading, empty and error states follow the tokens and these rules: loading uses skeletons of the
real layout; an empty list says what to do next ("No proposals yet. Share your key or the link
to propose to you."); an error says what failed and what to do, and a failed scan is never shown
as zero loans (today's rule). Wallet not connected: each area opens, and actions ask to connect.

## 7. Accessibility and responsiveness

- Real `button`, `a`, `input` and `label` elements; icon-only buttons have `aria-label`; a
  visible focus ring in the private colour on every focusable element.
- Text at least 4.5:1 against its background (3:1 from 24 px); targets at least 44 px.
- Breakpoints: phone below 640 px, desktop from 1024 px; two-column pages fall back to one
  column when the content is narrower than about 900 px; wide tables scroll inside their box.
- Motion only where it shows a change (a dialog opening, a value updating); `prefers-reduced-motion`
  turns it off.

## 8. Testing

- **Rust** (cloud workspace): the `lk` encoding round-trips; the BIP350 test vectors; a wrong
  checksum, a wrong prefix, mixed case, a 33-byte payload and an invalid x-only key are refused.
- **Unit** (sandbox shell, vitest with the real wasm): the key-check states of section 5.4 as a
  pure function; the route's acceptance of old hex keys; the sent-message migration.
- **Typecheck and lint** after every change.
- **The running app** (the owner's stack, built-in browser): every screen at 390 and 1280 px, in
  both themes; the
  flows propose (each key-check state, and path 2 with and without a directory entry), cancel,
  accept, receive, repay an installment and in full, claim, claim repayment, and liquidate when
  testnet has an overdue loan; no console errors. Only the testnet seed in `Bob.seed`, only on
  localhost.
- **Scripted runs** (owner's machine): `pnpm demo:testnet` and the regtest e2e, after their
  selectors are updated to the new labels.

## 9. Order of work

1. `lk1` keys: the wasm crate, the web's key handling and storage, the route, the e2e print-out,
   the docs. The owner rebuilds the wasm.
2. Tokens for both themes, the theme switch, fonts, the logo and icons, and the shared
   components.
3. The lender console.
4. The borrower app, phone and desktop.
5. The landing page.
6. Docs and screenshots, the demo script's selectors, a final pass in the browser.

## 10. Calls made for the owner, to check

- **Review and Repay become pages** with their own routes instead of modals, so that they fit a
  phone and a desktop and can be linked.
- **The sent-message records are migrated**; scan state and the cache simply rebuild.
- **Old hex links** to `/borrow/<key>` keep working by redirecting to `lk1`.
- **One `lk` prefix** for every network.
- **The theme follows the system**, with a System / Light / Dark switch remembered per browser.
- **The social image** is the light logo lockup on the ground colour; no further artwork was drawn for it.
- **The fonts are bundled**, never fetched from Google.

## 11. Left to the builder

The exact components' API, the CSS structure of the token mapping onto HeroUI, skeleton shapes,
micro-interactions within the motion rule, and the wording of error messages within section 5.6
and 6.5.
