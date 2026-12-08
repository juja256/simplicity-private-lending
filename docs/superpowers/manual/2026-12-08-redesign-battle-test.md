# Redesign battle test on Liquid testnet

The whole redesigned app on real data: both areas, every loan path, the key checks, amounts, units,
themes and widths, and what happens when things go wrong. It replaces the screen names of the
[October run](2026-10-29-private-lending-testnet.md) with the redesign's, and keeps its rules: stop
at a failure, capture it, never rebuild a transaction to get past one.

**Who does what.** [Y] is Yevhen, [C] is Claude in the desktop app's built-in browser. Seeds are
typed only by Yevhen, never into a chat, a log or a commit. Every on-chain step (Part D) broadcasts
testnet transactions from the two test wallets; Claude does them only after Yevhen's go-ahead for
this run.

**The asset pair on testnet** is tL-BTC collateral (8 decimals) and TEST principal (3 decimals), not
the USDt of the fixtures. TEST's 3 decimals exercise the amount rule in a way the fixtures could not.

## Part S: setup

- [ ] **S1. [Y] Postgres is up**, from `crates/indexer`: `./scripts/init_db.sh`, or start the
  existing dev container (October run, S1).
- [ ] **S2. [Y] The API runs**, from `crates/indexer`: `RUN_MODE=api cargo run -p lending-indexer`.
  `http://127.0.0.1:8000/ready` answers 200.
- [ ] **S3. [Y] The indexer worker runs**, second terminal, same folder:
  `RUN_MODE=indexer cargo run -p lending-indexer`, and has caught up (October run, S3). Public
  Esplora answered 429 before (`deployment/local-compose-check.md`): if the worker logs 429s,
  raise its poll interval.
- [ ] **S4. [Y] The dev server runs on 127.0.0.1**, from `web/`: `pnpm dev --host 127.0.0.1`.
  [C] checks that both `http://localhost:5173` and `http://127.0.0.1:5173` open: they are two
  origins, so each keeps its own wallet in the same browser.
- [ ] **S5. [Y] Two wallets.** In the built-in browser: the lender at `http://localhost:5173/lend`,
  the borrower at `http://127.0.0.1:5173/borrow`. Connect the lender's test seed and the borrower's
  (`Bob.seed`).
- [ ] **S6. [Y] Funds.** Borrower: tL-BTC for collateral and fees. Lender: TEST to lend, and
  tL-BTC for fees. The footer's "Get test assets" links the faucet.
- [ ] **S7. [Y] Go-ahead for Part D's broadcasts**, in the chat.

## Part A: before any wallet

- [ ] **A1. [C] Landing**, at 320, 375, 768 and 1280 px, light and dark: the hero's figures stay
  behind the outsider's frosted card; the "Borrow" and "Open the lender console" entrances, Docs,
  Source and Get test assets lead where they say; the stamp logo and favicon.
- [ ] **A2. [C] The theme switch:** System follows the OS, Light and Dark stick across a reload.

## Part B: the lender sets up (no transactions)

- [ ] **B1. [C] Lender header and Profile:** the top bar shows the short `lk1` key (8 characters,
  "…", 5); Profile shows all 61; "Copy key" copies the 61 characters and "Copy link to propose to
  you" copies `http://localhost:5173/borrow/lk1…`.
- [ ] **B2. [C] "Sign and publish" refuses bad terms**, each with a message at its field: an empty
  name; the shortest term above the longest; the smallest principal above the largest; an APR or a
  per-tL-BTC limit of 0; a principal with 4 decimals (TEST has 3); text in a number field.
- [ ] **B3. [C] Publish a name and terms** for the run: a small principal range, terms of 1 to 7
  days. "How borrowers see you" matches what the borrower's directory shows afterwards.
- [ ] **B4. [C] Odd names render as text:** `<b>x</b>`, an emoji, an Arabic name (right to left),
  and a name with a right-to-left override character: none changes the layout or the key next to
  it. Restore the run's name afterwards.
- [ ] **B5. [C] Remove from directory**, then publish again: the borrower's list drops and regains
  the entry.

## Part C: the borrower chooses and proposes (no transactions)

- [ ] **C1. [C] Choose a lender** lists the run's lender with its short key and terms.
- [ ] **C2. [C] "Have a key from your lender?"** The lender's key opens Propose without
  directory terms (the pasted path). The borrower's own key is refused. A key with a changed
  character is refused as not valid. A key pasted with spaces or a newline, and an all-uppercase
  key, are accepted or refused clearly, never misread.
- [ ] **C3. [C] Routes:** the lender's copied link opens Propose for that lender; `/borrow/` plus
  the lender's 64-hex key redirects to `/borrow/lk1…`; `/borrow/nope` returns to the list with
  "That isn't a valid lending key. Choose a lender below."
- [ ] **C4. [C] The key check, from the directory**, with the real wasm: the lender's key matches;
  empty shows the warning and "Send to the directory's key anyway"; another valid key is blocked
  with "Propose to the key you pasted instead"; a broken key is blocked. Opening another lender
  clears the field.
- [ ] **C5. [C] The form refuses what the terms don't allow:** principal below or above the range,
  days outside it, APR below the lowest, collateral below "At least … for this amount", too many
  decimals for TEST and for tL-BTC, letters.
- [ ] **C6. [C] Units mid-form:** switch the Balance unit to tLsats and back with collateral typed;
  the amount survives and the floor follows the unit.
- [ ] **C7. [C] The message limit:** a message just under and just over the byte limit, in
  Ukrainian and with emoji (more than one byte each); over the limit blocks sending.
- [ ] **C8. [C] The summary:** "You repay … by …" is exact under the amount rule, and the outsider
  view shows nothing but that a loan was created.

## Part D: the loans, on chain (after S7)

Record each transaction id in the results.

- [ ] **D1. Proposal A**, from the directory with the key matching: "Lock collateral and send".
  My loans shows "Waiting for …" with "Cancel and take collateral back"; the balance drops.
- [ ] **D2. The lender sees A:** "Received just now, creation not confirmed yet", then the block;
  the terms badges; Review shows the same figures as the borrower to the last digit, the Per
  tL-BTC rate with two decimals rounded up, and "Opened and verified with your key".
- [ ] **D3. Accept A** with a private reply: "Accept and lend". A leaves Proposals and shows in
  the Loan book.
- [ ] **D4. The borrower receives:** "… accepted", "Receive … TEST"; the principal reaches the
  wallet; the reply shows under Messages.
- [ ] **D5. An installment** on Repay: "This is an installment", the collateral it releases and
  what's left. After it confirms, My loans and the Loan book agree on paid, owed and released.
- [ ] **D6. The lender claims the installment** ("Claim … TEST").
- [ ] **D7. The borrower pays the rest** ("All I owe"), the lender "Claim repayment"; both sides
  show the loan closed, and the borrower's collateral back.
- [ ] **D8. Proposal B, cancelled** before acceptance: the collateral comes back, and B leaves the
  lender's Proposals.
- [ ] **D9. Proposal C by pasted key** while the lender is removed from the directory: the lender
  sees it with "No terms published", and can still accept it.
- [ ] **D10. Proposal D, 1 day**, accepted: "Liquidate" is not offered before the expiry. About
  1,440 blocks later [C] comes back: the lender liquidates, the borrower's card shows it, and a
  principal not yet received can still be received.
- [ ] **D11. (If it can be forced) A failed broadcast** leaves "Broadcast again" on the card, and
  broadcasting again does not send twice.

## Part E: across the app, on real data

- [ ] **E1. Amounts:** on every screen, a whole amount has no decimals, any other has at least
  two, none is rounded; the same loan reads the same on both sides.
- [ ] **E2. tLsats:** with the Balance unit on tLsats, no screen shows an amount in tL-BTC, the
  inputs take whole sats, and rates stay per 1 tL-BTC.
- [ ] **E3. Widths and themes:** every real screen at 375 and 1280 px, light and dark; the
  lender's tables turn into cards on a phone and every action shows.
- [ ] **E4. Interruptions:** reload during a send; back and forward through a flow; the same area
  in two tabs; disconnect and reconnect the wallet. Nothing is sent twice and nothing is lost.
- [ ] **E5. The indexer goes away:** [Y] stops the API mid-session. Both areas say the directory
  and the loans couldn't be loaded; they don't spin forever. [Y] starts it again: the pages
  recover, live updates included.
- [ ] **E6. What leaves the browser:** in the network log, no request or response carries a loan's
  amounts, assets, rate or term in the clear, and no URL holds them.
- [ ] **E7. The console** stays free of errors and React warnings through the run.

## Results

| Step | Result | Transactions | Notes |
| ---- | ------ | ------------ | ----- |
