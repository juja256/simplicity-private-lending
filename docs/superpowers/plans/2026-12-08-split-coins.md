# Split Coins Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A borrower with fewer than three confirmed tL-BTC coins can split them, from Propose's
notice or the wallet menu, in one signed transaction to the wallet's own addresses, then propose.

**Architecture:** A pure rule plans the split (inputs, four small coins, the remainder) and says
when a split is allowed; a flow builds the PSET with `buildPset` like the other flows, checks
that every output but the fee is the wallet's, and finalizes; a dialog runs it through
`usePrivateTransaction().run` and `PrivateTxShell`, so saving, "Broadcast again" and progress
come for free. Propose's coin notice and the wallet menu open the dialog.

**Tech Stack:** React 19, HeroUI v3, TypeScript, LWK wasm (`lwk_wasm`), vitest (Node, no DOM).

**Spec:** `docs/superpowers/specs/2026-12-08-split-coins-design.md`

## Global Constraints

- Only wallets where `isPrivateCapable(signerType)` (seed, Jade); elsewhere nothing shows.
- Four small coins of 2,000 sats each; the remainder (the PSET's change) at least 2,000 sats.
- Inputs: confirmed coins of the policy asset only, largest first, as few as cover the outputs,
  the fee reserve and the remainder.
- Outputs only to new addresses of the wallet's change chain (`deps.addresses.nextChange`);
  blinding `'local'`; `pset.addDetails(deps.wollet)` so Jade sees them as the wallet's.
- Before returning the PSET for signing, the flow refuses unless every output but the fee pays
  one of the scripts it derived, and the only value leaving the wallet is the fee.
- Exact copy: button and dialog title "Split coins"; Propose's notice "A proposal needs 3
  confirmed {symbol} coins, and your wallet has {n}."; while a split waits: "Splitting your coins.
  The form unlocks when the transaction confirms, in about a minute."; dialog lines "Everything
  stays in your wallet except the fee." and, as public, "A transaction from your wallet to itself.
  Not the amounts."; done: "Coins split. They count once confirmed, in about a minute."; menu
  label "Coins".
- Amounts through the app's `AmountFormat` (`useAmountFormat`), so they follow the Balance unit
  and the one amount rule. Sentence case, 44 px targets, both themes, phone and desktop.
- Tests are vitest, `src/**/*.test.ts`, in Node. Run from `web/`: `pnpm test`, `pnpm exec tsc -b`,
  `pnpm exec eslint .`. Never print a seed phrase.

## Review Focus

1. Two splits at once: while a split is saved and not yet confirmed (sent or unsent), no second
   split is offered; Propose shows the waiting note, the dialog offers "Broadcast again". Test in
   Task 1 (`splitAllowed`).
2. An unsent proposal holds the coins: no split while a `private_create_offer` record is `built`.
   Test in Task 1.
3. The wallet lags the block by a minute or two (battle test F3): a split confirmed while the
   wallet still counts fewer than 3 coins shows the waiting note, never the button. Test in
   Task 1 (`coinNotice`).
4. The balance just covers it: a remainder of exactly 2,000 sats is allowed, 1,999 refused. Test
   in Task 1.
5. The fee rate not loaded yet (0): no plan, no button. Test in Task 1.

---

### Task 1: The split's rules

**Files:**
- Create: `web/src/privateLending/splitCoins.ts`
- Test: `web/src/privateLending/splitCoins.test.ts`

**Interfaces:**
- Consumes: `estimateFeeBudgetSats` (`web/src/lwk/weights.ts`), `CONFIDENTIAL_OUTPUT_WEIGHT_UNITS`
  (`web/src/privateLending/repayWeights.ts`), `CREATION_MIN_COINS` (`web/src/privateLending/wallet.ts`),
  `PrivateTxRecord` (`web/src/providers/pendingTransactions/types.ts`).
- Produces:
  - `SPLIT_SMALL_COINS = 4`, `SPLIT_SMALL_COIN_SATS = 2_000n`, `SPLIT_MIN_REMAINDER_SATS = 2_000n`,
    `SPLIT_EXTRA_WEIGHT_UNITS = SPLIT_SMALL_COINS * CONFIDENTIAL_OUTPUT_WEIGHT_UNITS`
  - `type SplitPlan<T> = { ok: true; inputs: T[]; feeReserveSats: bigint; remainderSats: bigint; coinsAfter: number } | { ok: false; reason: 'no-coins' | 'too-small' | 'no-fee-rate'; needSats?: bigint }`
  - `type SplitPlanOk<T> = Extract<SplitPlan<T>, { ok: true }>`
  - `planSplit<T>(coins: readonly T[], valueOf: (coin: T) => bigint, feeRate: number): SplitPlan<T>`
    (`coins` are the confirmed policy-asset coins; `coinsAfter = coins.length - inputs.length + SPLIT_SMALL_COINS + 1`)
  - `splitAllowed(privateTxs: PrivateTxRecord[]): boolean`
  - `type CoinNotice = { kind: 'none' } | { kind: 'few'; have: number } | { kind: 'splitting' }`
  - `coinNotice(confirmedCoins: number, privateTxs: PrivateTxRecord[]): CoinNotice`

- [ ] **Step 1: Write the failing tests** in `splitCoins.test.ts`, coins as plain bigints with
  `valueOf = v => v`, fee rate 100 sat/kvb (testnet's usual):
  - `planSplit([], v => v, 100)` → `{ ok: false, reason: 'no-coins' }`
  - `planSplit([200_000n], v => v, 0)` → `{ ok: false, reason: 'no-fee-rate' }`
  - one coin of 200,000: `ok`, `inputs` `[200_000n]`, `coinsAfter` 5, and
    `remainderSats === 200_000n - 4n * 2_000n - feeReserveSats`
  - coins `[1_000n, 150_000n, 3_000n]`: `inputs` `[150_000n]` only (largest first, fewest)
  - the boundary, with `r = estimateFeeBudgetSats(SPLIT_EXTRA_WEIGHT_UNITS, 100, 1)`: one coin of
    `8_000n + r + 2_000n` is `ok` with `remainderSats` 2,000; one coin of 1 sat less is
    `{ ok: false, reason: 'too-small', needSats: 1n }`
  - `splitAllowed`: true for `[]`; false with a `private_split_coins` record whose
    `confirmationStatus` isn't confirmed (either `broadcastStatus`); true once it is confirmed;
    false with a `private_create_offer` record in `broadcastStatus: 'built'`
  - `coinNotice(3, [])` → `none`; `coinNotice(2, [])` → `{ kind: 'few', have: 2 }`;
    `coinNotice(2, [unconfirmed split])` → `splitting`; `coinNotice(2, [split confirmed 1 minute ago])` → `splitting`
    (the wallet lags); `coinNotice(2, [split confirmed 10 minutes ago])` → `few` (something else
    spent them). Use `updatedAt` for "confirmed at"; the lag window is a constant
    `SPLIT_WALLET_LAG_MS = 5 * 60_000`.

- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm exec vitest run src/privateLending/splitCoins.test.ts`
  Expected: FAIL, module not found.

- [ ] **Step 3: Implement** the constants and the four functions in `splitCoins.ts`. `planSplit`
  sorts descending, adds coins until their sum covers `4 * SPLIT_SMALL_COIN_SATS +
  estimateFeeBudgetSats(SPLIT_EXTRA_WEIGHT_UNITS, feeRate, inputs.length) + SPLIT_MIN_REMAINDER_SATS`.
  `coinNotice` takes `now` from `Date.now()` through an optional third parameter `now = Date.now()`
  so the tests pass it.

- [ ] **Step 4: Run them to see them pass**
  Run: `pnpm exec vitest run src/privateLending/splitCoins.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add web/src/privateLending/splitCoins.ts web/src/privateLending/splitCoins.test.ts`
  `git commit -m "web: the rules of a coin split: four small coins, the rest, and when it is allowed"`

### Task 2: The split transaction

**Files:**
- Create: `web/src/privateLending/flows/splitCoins.ts`
- Create: `web/src/privateLending/splitCheck.ts`, test `web/src/privateLending/splitCheck.test.ts`
- Modify: `web/src/providers/pendingTransactions/types.ts` (`PrivateTxKind`)
- Modify: `web/src/privateLending/hooks/usePrivateTransaction.ts` (`PrivateTransactionTarget`, `run`)
- Test: `web/src/privateLending/offerView.test.ts` (add one case)

**Interfaces:**
- Consumes: `planSplit`, `SPLIT_SMALL_COINS`, `SPLIT_SMALL_COIN_SATS` (Task 1);
  `PrivateFlowDeps`; `walletCoinInput`, `fetchPrevoutTxs`, `prevoutsOf`,
  `assertAllInputsFinalized` (`flows/shared.ts`); `buildPset` (`lwk/psetBuilder.ts`);
  `UpdatedPset` (`lwk/updatedPset.ts`).
- Produces:
  - `PrivateTxKind` gains `'private_split_coins'`; `PrivateTransactionTarget` gains
    `{ kind: 'private_split_coins' }`, saved with `offerTxid` = its own txid, as a creation is.
  - `interface SplitOutputFact { scriptHex: string; asset: string; amount: bigint; isFee: boolean }`
  - `checkSplitOutputs(outputs: SplitOutputFact[], ownScripts: ReadonlySet<string>, inputsTotal: bigint, policyAsset: string): void`
    throws `Error('The split pays an address outside your wallet.')` or
    `Error('The split sends more than its fee out of your wallet.')`
  - `interface SplitSummary { coinsAfter: number; feeSats: bigint }`
  - `buildSplitCoins(deps: PrivateFlowDeps): Promise<UpdatedPset<SplitSummary>>`, which splits the
    confirmed policy-asset coins of `deps.walletUtxos()` (`isConfirmedWalletUtxo`, asset
    `deps.assets.policy`), as `selectCreationCoins` filters them

- [ ] **Step 1: Write the failing tests**
  - `splitCheck.test.ts`: five own outputs and a fee balancing the inputs pass; a sixth output to
    a script not in `ownScripts` throws "The split pays an address outside your wallet."; own
    outputs plus fee summing to less than `inputsTotal` throws "The split sends more than its fee
    out of your wallet."; an output of another asset throws the first message.
  - `offerView.test.ts`: `offerTxState` with a `private_split_coins` record whose `offerTxid` is
    its own txid returns the same state as with no records, for an offer of another txid.

- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm exec vitest run src/privateLending/splitCheck.test.ts src/privateLending/offerView.test.ts`
  Expected: FAIL (module not found; the new kind doesn't type-check).

- [ ] **Step 3: Implement**
  - The kind and the target; in `run`, save `offerTxid: txid` for `private_split_coins` as for
    `private_create_offer`.
  - `checkSplitOutputs` in `splitCheck.ts`.
  - `buildSplitCoins`: plan with `planSplit(confirmedPolicyCoins, c => c.unblinded().value(), deps.feeRate)`
    (throw a plain `Error` naming the reason when not `ok`); take five addresses with
    `deps.addresses.nextChange(deps.wollet, 5)`, four for the small coins (confidential, their
    blinding pubkey) and the fifth as `changeAddress`; `buildPset({ …, blinding: 'local' })`;
    `pset.addDetails(deps.wollet)`; feed `checkSplitOutputs` from the PSET's outputs before
    returning; `finalize` as `claimPrincipal.ts` does for wallet inputs
    (`deps.wollet.finalize(signed).extractTx()`, `assertAllInputsFinalized(tx, 'The split')`),
    summary `{ coinsAfter: plan.coinsAfter, feeSats }`.

- [ ] **Step 4: Run them to see them pass**, then the whole suite and the type check
  Run: `pnpm exec vitest run src/privateLending/splitCheck.test.ts src/privateLending/offerView.test.ts && pnpm test && pnpm exec tsc -b`
  Expected: all PASS, no type errors (a `switch` over `PrivateTxKind` elsewhere may need the new
  kind: give it the creation's treatment or none, never a loan's).

- [ ] **Step 5: Commit**
  `git commit -m "web: the coin split transaction, checked to pay only the wallet before signing"`

### Task 3: The dialog and where it opens

**Files:**
- Create: `web/src/components/modals/private/SplitCoinsDialog.tsx`
- Modify: `web/src/privateLending/splitCoins.ts` (+ test): `splitSummaryRows`
- Modify: `web/src/areas/borrow/ProposalPage.tsx` and `ProposeView.tsx` (the notice)
- Modify: `web/src/privateLending/wallet.ts` (`pickCreationCoins`' message)
- Modify: `web/src/components/WalletButton.tsx` (the "Coins" row)
- Modify: `docs/docs/private-loans/guide.md` (one paragraph)

**Interfaces:**
- Consumes: Tasks 1 and 2; `PrivateTxShell`; `usePrivateTransaction`; `usePrivateFlowDeps`;
  `usePolicyAssetUtxos`; `useAmountFormat`; `isPrivateCapable`.
- Produces:
  - `splitSummaryRows(plan: SplitPlanOk<unknown>, coinsNow: number, fmt: AmountFormat): TransactionSummaryRow[]`
    giving the rows "Coins" → "{coinsNow} now, {coinsAfter} after: 4 of {fmt.collateral(2_000n)} and 1 of {fmt.collateral(remainder)}"
    and "Fee" → `fmt.collateral(feeReserveSats)` (labelled as at most)
  - `SplitCoinsDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void })`

- [ ] **Step 1: Write the failing test** in `splitCoins.test.ts`: `splitSummaryRows` with a
  plan of 200,000 sats in, fee reserve 300 and the fixture's L-BTC `AmountFormat`
  (`FIXTURE_FMT` in `web/src/pages/Components/lender/fixtures.ts`) gives
  `{ label: 'Coins', value: `1 now, 5 after: 4 of 0.00002 tL-BTC and 1 of ${FIXTURE_FMT.collateral(plan.remainderSats)}` }`
  and `{ label: 'Fee', value: FIXTURE_FMT.collateral(300n) }`.

- [ ] **Step 2: Run it to see it fail**
  Run: `pnpm exec vitest run src/privateLending/splitCoins.test.ts`
  Expected: FAIL, `splitSummaryRows` not exported.

- [ ] **Step 3: Implement**
  - `splitSummaryRows`.
  - `SplitCoinsDialog`, modelled on `CreatePrivateOfferModal`: `PrivateTxShell` titled and
    labelled "Split coins", the summary rows, the two fixed lines of the Global Constraints as its
    children, `execute = () => run({ kind: 'private_split_coins' }, () => buildSplitCoins(deps))`,
    the unsent record of kind `private_split_coins` as `unsentTx`, done text "Coins split. They
    count once confirmed, in about a minute." A plan that isn't `ok` shows its reason in words
    (`no-coins`: "Your wallet has no confirmed tL-BTC to split." with the "Get test assets" link;
    `too-small`: "Too little tL-BTC to split: it needs {fmt.collateral(needSats)} more.") and no
    button.
  - Propose: `coinNotice(coins.length, privateTxs)` replaces the coin-count case of
    `creationCoinsProblem`: `few` shows the notice sentence with a "Split coins" button that opens
    the dialog (disabled unless `splitAllowed`); `splitting` shows the waiting sentence. The other
    coin problem (can't pay the collateral) is unchanged. The page refetches
    `usePolicyAssetUtxos` when the wallet refreshes, so the form unlocks without a reload.
  - `pickCreationCoins`' message ends "…Your wallet has {n}. Split your coins first." instead of
    "Send part of your balance to your own address to split it."
  - Wallet menu, when `isPrivateCapable(signerType)`: under "Balance unit", a row "Coins" with the
    count of confirmed tL-BTC coins and a "Split coins" button (disabled unless `splitAllowed`)
    that opens the dialog.
  - Guide: a short paragraph under making a proposal: why three coins, and "Split coins".

- [ ] **Step 4: Verify**
  Run: `pnpm test && pnpm exec tsc -b && pnpm exec eslint .`
  Expected: all PASS. The notice, the menu row and the dialog are checked live in Task 4.

- [ ] **Step 5: Commit**
  `git commit -m "web: split coins from Propose's notice and the wallet menu"`

### Task 4: On testnet, then hand over

**Files:**
- Modify: `docs/superpowers/handoff/2026-12-08-battle-test-findings.md` (F1's status)

- [ ] **Step 1:** Rebuild the Compose web image (`deployment/`), or run `pnpm dev`, and hand over
  to Yevhen and Claude in the desktop app for the live check: the e2e borrower wallet, at 2
  coins, opens Propose to Battle Test Capital, sees the notice, splits, waits for the block, and
  sends proposal C by pasted key with the lender out of the directory (battle test D9); the menu's
  "Coins" count goes 2 → 6 → 3. With Jade if one is at hand: the device shows the outputs as the
  wallet's.
- [ ] **Step 2:** Mark F1 fixed in the findings file with the split's txid, and commit.
