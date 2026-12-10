# Borrower Without the App Indexer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A borrower finds its offers in its own wallet history and follows each loan by walking
its spends on Esplora, so it can see, claim, pay installments and repay with the app indexer
unreachable. Lenders and the directory stay on the indexer.

**Architecture:** The wasm recognises the borrower's own creation from the transaction alone
(`isOwnCreation`), so Part B later changes only the Rust derivation behind it. The borrower's
offers come from LWK's wallet history and open through the existing gate, with nothing fetched.
`walkOffer` follows a verified offer's outputs with Esplora's outspends and yields the same view
the indexer serves (`status` and typed UTXOs, here `OfferTracking`), classified by the offer's own
scripts, so `candidate.ts`, `offerView.ts` and every flow keep working unchanged. A chain-tip poll
replaces the indexer's event stream for the borrower.

**Tech Stack:** Rust (`private-lending-core`, `private-lending-wasm`, wasm-pack), TypeScript,
React 19, TanStack Query 5, LWK wasm (`lwk_wasm`), Esplora REST, vitest (Node).

**Spec:** `docs/superpowers/specs/2026-12-09-wallet-buildable-private-lending-design.md` (§1 Part A,
§2, §3, §6, §8 "Esplora instead of the indexer", §10 Part A, §11.1)

## Global Constraints

- Today's protocol only: no change to the marker, terms, derivations, range-proof messages or
  covenants. "Part A changes no format and breaks nothing" (§9).
- The borrower reads its keys, its wallet history and Esplora. The directory and lenders' discovery
  stay on the indexer (§6.3). No new on-chain or indexer field (§3 anti-goals).
- Every offer still passes `openAndVerifyOffer`, and every outpoint handed to a builder is still
  checked on chain by the builder: Esplora is untrusted exactly as the indexer is (§6.4).
- An offer is the borrower's only if its creation pays output 0 to the wallet (§6.1, the ownership
  filter). Everything else in the history is skipped without being opened.
- Seed and Jade only, through LWK's wallet sync. The manifest-wallet path of §6.1
  (`getWalletDescriptor`) is not built: no such connector exists yet.
- Browser storage is a cache: clearing it loses nothing, and a fresh browser finds the same offers
  (§3 anti-goal).
- Confirmed data only, as the indexer serves: a creation or a spend still in the mempool is not
  listed yet (a call made in this plan, so that `offerView`'s pending-transaction rules keep their
  meaning).
- Commands: from `web/`, `pnpm build:wasm`, `pnpm test`, `pnpm exec tsc -b`, `pnpm exec eslint .`;
  from the repo root, `cargo test -p private-lending-core -p private-lending-wasm`.

## Review Focus

1. The wallet's sync has not reached a new creation yet: the offer is simply absent, then listed at
   the next sync, never shown as lost or invalid. Test in Task 3
   (`a creation found in a later sync is listed then`).
2. A spend still in the mempool (an installment just broadcast): the walk counts the output as
   unspent, so the action stays blocked by the saved transaction's record, not by the walk. Test in
   Task 2 (`treats a spend still in the mempool as unspent`).
3. An Esplora request that fails mid-walk: the walk rejects as a whole; no partial view is shown as
   the loan's state. Test in Task 2 (`a failed outspends request fails the walk`).
4. A loan with many installments: the walk follows at most `MAX_LOAN_INSTALLMENTS + 1` loan
   outputs, and a transaction whose outputs are all spent two blocks deep is not read again. Tests
   in Task 2 (`stops past the most steps a loan can have`, `re-reads a transaction until every
   output is spent two blocks deep`).
5. The indexer is down: the borrower's pages still list and act, while lender pages fail as today.
   Checked on testnet in Task 6 with the indexer stopped; Task 4's `borrowerOffers` takes no API
   URL at all.

---

### Task 1: Recognising one's own creation from the transaction

**Files:**
- Modify: `crates/private-lending-core/src/offer.rs` (add `is_own_offer`; `open_as_borrower` calls it)
- Modify: `crates/private-lending-core/src/lib.rs` (export it)
- Modify: `crates/private-lending-wasm/src/scan.rs` (add `isOwnCreation`)
- Test: the `tests` modules of both files

**Interfaces:**
- Produces:
  - core: `pub fn is_own_offer(borrower: &LendingKey, found: &FoundOffer) -> bool`: output 3's
    nonce is the borrower's ephemeral public key for this creation (today:
    `ephemeral_key(borrower, &found.first_input, found.borrower_nft, found.lender_nft)`).
  - wasm: `isOwnCreation(borrower: LendingKey, creationTxHex: string): boolean`. False for a
    transaction without a marker of this program (`find_offer` gives `None`) and for another key's
    offer. Throws `bad-input: …` for hex that is not a transaction.

- [ ] **Step 1: Write the failing tests**
  - core `offer.rs`: `is_own_offer_agrees_with_opening`: on the module's sample offer,
    `is_own_offer` is true for its borrower and false for `LendingKey::from_master_blinding_key(&[9; 32])`.
  - wasm `scan.rs`: `own_creation_is_recognised_from_the_transaction`, with the parity fixture:
    `isOwnCreation(borrower, creation_tx)` true; with the lender's key false; with the key of
    `[3; 32]` false; for `loan.acceptance_tx` (no marker) false. And
    `malformed_hex_is_bad_input`: `"zz"` gives an error starting `bad-input:`.
- [ ] **Step 2: Run them to see them fail**
  Run: `cargo test -p private-lending-core is_own_offer && cargo test -p private-lending-wasm own_creation`
  Expected: FAIL, `is_own_offer` and `is_own_creation` not found.
- [ ] **Step 3: Implement** `is_own_offer` by moving the nonce comparison out of
  `open_as_borrower`, which then starts with `if !is_own_offer(..) { return Err(OpenError::NotMine) }`.
  `isOwnCreation` parses the transaction with `crate::open::parse_tx`, calls
  `find_offer(&tx, crate::program_id())` and `is_own_offer`.
- [ ] **Step 4: Run them to see them pass**
  Run: `cargo test -p private-lending-core -p private-lending-wasm`
  Expected: PASS, every test.
- [ ] **Step 5: Rebuild the wasm and check the binding**
  Run: `cd web && pnpm build:wasm && grep -c isOwnCreation src/wasm/private-lending/private_lending_wasm.d.ts`
  Expected: `1` or more.
- [ ] **Step 6: Commit**
  `git add crates/private-lending-core/src crates/private-lending-wasm/src/scan.rs`
  `git commit -m "wasm: isOwnCreation recognises a borrower's creation from the transaction alone"`

### Task 2: Following a verified offer on chain

**Files:**
- Create: `web/src/privateLending/chainWalk.ts`
- Test: `web/src/privateLending/chainWalk.test.ts`
- Modify: `web/src/privateLending/candidate.ts` (add `OfferTracking`; every function takes it)
- Modify: `web/src/test/privateChain.ts` (add `fakeChainReader`)

**Interfaces:**
- Consumes: `VerifiedOffer` (`verify.ts`), `fetchTxOutspends`, `fetchTxStatus`
  (`api/esplora/methods.ts`), `EsploraOutspend` (`api/esplora/schemas.ts`), `CREATION_OUTPUT`,
  `ACCEPTANCE_OUTPUT`, `INSTALLMENT_OUTPUT`, `REPAYMENT_OUTPUT`, `MAX_LOAN_INSTALLMENTS`,
  `NFT_AMOUNT` (`simplicity/private-lending/layout.ts`).
- Produces:
  - `candidate.ts`: `export type OfferTracking = Pick<PrivateCandidateDetails, 'status' |
    'created_at_height' | 'updated_at_height' | 'utxos'>`. `unspentUtxo`, `unspentCarries`,
    `acceptanceTxid`, `latestLoanUtxo`, `closedLoanUtxo`, `principalClaimTxid`,
    `borrowerNftOutpoint`, `repaymentBorrowerNftOutpoint` and `loanBorrowerNftOutpoint` take
    `OfferTracking` where they took `PrivateCandidateDetails`; bodies unchanged.
  - `chainWalk.ts`:
    - `export interface ChainReader { tx(txid: string): Promise<Transaction>; outspends(txid: string): Promise<EsploraOutspend[]>; height(txid: string): Promise<number | null> }`
      (`height`: the block height of a confirmed transaction, `null` in the mempool).
    - `export const SETTLED_DEPTH = 2`
    - `export function esploraChainReader(deps: Pick<PrivateFlowDeps, 'fetchTx' | 'fetchTipHeight'>, fetchers?: { outspends: typeof fetchTxOutspends; status: typeof fetchTxStatus }): ChainReader`
    - `export async function walkOffer(offer: VerifiedOffer, chain: ChainReader): Promise<OfferTracking | null>`
      (`null` while the creation is unconfirmed).
  - `test/privateChain.ts`: `export function fakeChainReader(heights: Record<string, number | null>, ...extraHex: string[]): ChainReader`
    over the fixture's transactions and `extraHex`: `outspends` finds the spender among them,
    `height` reads `heights` (a txid missing from it is unknown: the call rejects).

The walk tracks the creation's outputs 3 (`pending_offer`) and 4 (`carry`), reads each tracked
output's spend from its transaction's outspends (one request per transaction), counts a spend only
once its spender is confirmed, and classifies it by the offer's scripts (the indexer's rules in
`crates/indexer/src/indexer/trackers/private_offers/core.rs`, checked here against the offer's own
scripts):

| Tracked output | Confirmed spender `T`, spending it at input `i` | Effect |
|---|---|---|
| `pending_offer` | `T` output 0 holds one explicit lender NFT at a provably unspendable script | status `cancelled` |
| `pending_offer` | `T` output 0 at `offer.scripts.activeOffer` | status `active`; track `active_offer` T:0, `principal` T:1 |
| `active_offer` | `i = 1`, output 0 one explicit borrower NFT at a provably unspendable script, output 1's `jet_sha256_hex()` = `repaymentOutputScriptHash` | status `repaid`; track `repayment` T:1 |
| `active_offer` | `i = 1`, output 0 one explicit borrower NFT, output 2's hash = `installmentOutputScriptHash`, outputs 3 and 4's = `principalOutputScriptHash` | track `active_offer` T:1, `installment` T:2, `carry` T:3 and T:4 |
| `active_offer` | `i = 0`, output 0 one explicit lender NFT at a provably unspendable script | status `liquidated` |
| any | anything else | the spend is recorded, nothing else changes |

`created_at_height` of a UTXO is its transaction's height, `spent_at_height` the spender's
(`EsploraOutspend.status.block_height`), the offer's `updated_at_height` the height of its last
status change (the creation's at first). UTXOs are listed by `created_at_height`, then in the order
the walk found their transaction, then by `vout`. A walk that would follow a
`MAX_LOAN_INSTALLMENTS + 2`th loan output throws `Error('the loan has more steps than a loan can
have')`. `esploraChainReader` keeps a transaction's outspends in a module-level `Map` once every
output is spent by a transaction confirmed at least `SETTLED_DEPTH` blocks below the tip, and reads
it again until then.

- [ ] **Step 1: Write the failing tests** in `chainWalk.test.ts`, offers from `openOffer('borrower')`,
  heights creation 100, acceptance 101, installment 102 unless a case says otherwise, extra
  transactions from `standIn`:
  - `walks the parity fixture to an active loan with one installment`: status `active`,
    `created_at_height` 100, `updated_at_height` 101, and `utxos` exactly: `pending_offer`
    creation:3 spent by the acceptance at 101; `carry` creation:4 spent by the installment at 102;
    `active_offer` acceptance:0 spent by the installment at 102; `principal` acceptance:1 unspent;
    `active_offer` installment:1, `installment` installment:2, `carry` installment:3 and
    installment:4, unspent, all created at 102.
  - `lists nothing for an unconfirmed creation`: creation height `null` → `null`.
  - `treats a spend still in the mempool as unspent`: acceptance height `null` → status
    `pending`, `pending_offer` unspent, no `active_offer`.
  - `a pending offer whose spend burns the lender NFT is cancelled`: a stand-in spending
    creation:3 at input 0 with output 0 `{ script: BURN_SCRIPT, asset: lenderNft, value: 1n }` →
    `cancelled`.
  - `a loan spend in no branch's layout records only the spend`: a stand-in spending
    acceptance:0 at input 1 with `WALLET_SCRIPT` outputs → status `active`, `active_offer`
    acceptance:0 spent by it, no other UTXO added.
  - `a liquidation burns the lender NFT at input 0` → `liquidated`.
  - `a claimed principal is spent`: a stand-in spending acceptance:1 at input 0 → `principal`
    acceptance:1 spent by it, status unchanged, and `principalClaimTxid(creationTxid, tracking)`
    is the stand-in's txid.
  - `a full repayment pays the repayment lock`: a stand-in spending installment:1 at input 1, output
    0 the borrower NFT at `BURN_SCRIPT`, output 1 at `pinnedAuthCovenant(deps, offer, 'repayment').script`
    → `repaid`, `repayment` stand-in:1 unspent.
  - `a failed outspends request fails the walk`: a reader whose `outspends` rejects → `walkOffer` rejects.
  - `stops past the most steps a loan can have`: a reader whose every loan output is spent, at
    input 1, by a fresh stand-in shaped as an installment (output 0 the borrower NFT at
    `WALLET_SCRIPT`, output 1 at `WALLET_SCRIPT`, output 2 at the `'installment'` covenant's
    script, outputs 3 and 4 at the `'principal'` one, from `pinnedAuthCovenant`) → rejects with
    the message above. The reader builds each stand-in when asked, not 1026 up front.
  - `re-reads a transaction until every output is spent two blocks deep`: `esploraChainReader`
    with stub fetchers and a tip of 110: outspends all spent at 109 are fetched again on the next
    call; all spent at 108 are not.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm exec vitest run src/privateLending/chainWalk.test.ts`
  Expected: FAIL, module not found.
- [ ] **Step 3: Add `OfferTracking`** to `candidate.ts` and retype its functions; run
  `pnpm exec tsc -b`, expected clean (the indexer's type satisfies the narrower one).
- [ ] **Step 4: Implement** `fakeChainReader`, `esploraChainReader` and `walkOffer`.
  "Provably unspendable" is `scriptPubkey().isProvablyUnspendable()`; "one explicit NFT" is
  `asset()?.toString() === nft && value() === NFT_AMOUNT`, as `loan.ts` checks them.
- [ ] **Step 5: Run them to see them pass**
  Run: `pnpm exec vitest run src/privateLending/chainWalk.test.ts && pnpm test`
  Expected: PASS, and no other test changed.
- [ ] **Step 6: Commit**
  `git add web/src/privateLending/chainWalk.ts web/src/privateLending/chainWalk.test.ts web/src/privateLending/candidate.ts web/src/test/privateChain.ts`
  `git commit -m "web: walkOffer follows a verified offer's spends on Esplora"`

### Task 3: The borrower's offers from its wallet history

**Files:**
- Create: `web/src/privateLending/walletOffers.ts`
- Test: `web/src/privateLending/walletOffers.test.ts`
- Modify: `web/src/privateLending/scan.ts` (candidates for the lender only; the borrower's creation
  from Esplora in `loadVerifiedOffer`)
- Modify: `web/src/privateLending/scanStore.ts` (the borrower's store key)
- Modify: `crates/private-lending-wasm/src/scan.rs` (remove `isOwnCandidate` and its assertions)

**Interfaces:**
- Consumes: `isOwnCreation` (Task 1), `openAndVerifyOffer`, `ScanState`, `ScanStore`,
  `ScanResult`, `OpenedOfferCache`.
- Produces:
  - `export interface WalletCreation { txid: string; hex: string; height: number }`
  - `export function walletCreations(wollet: Pick<Wollet, 'transactions'>): WalletCreation[]`:
    confirmed wallet transactions with at least `CREATION_OUTPUT.carrySupply + 1` outputs whose
    output 0 is the wallet's (`walletTx.outputs()[0]?.get() !== undefined`), newest first. Every
    lwk object it reads is freed.
  - `export async function syncBorrowerOffers(deps: PrivateFlowDeps, key: LendingKey, creations: readonly WalletCreation[], store: ScanStore, cache?: OpenedOfferCache): Promise<ScanState>`:
    every result has role `borrower`. A creation not in the stored state, or stored with an
    indeterminate code (`unknown`), is checked: `isOwnCreation` false → nothing stored; true →
    opened through the gate with its wallet hex, stored `verified` or `invalid` with the gate's
    code. `syncedHeight` is the highest creation height seen, or the stored one. Nothing is
    fetched.
  - `scanStore.ts`: `export function borrowerScanStoreKey(network: string, pubkey: string): string`
    = `JSON.stringify([network, 'wallet', pubkey])`, and `export function kvBorrowerStore(kv: ScanKv, network: string): ScanStore`,
    with the same codec as the lender's.
  - `scan.ts`: `syncOffers` lists lender results only: a candidate is checked when its view tag
    matches, and borrower results found in a stored lender state are dropped when it loads.
    `loadVerifiedOffer(deps, key, txid, 'borrower', apiBaseUrl)` takes the creation from
    `deps.fetchTx(txid)` (Esplora, its txid checked) and never asks the indexer; the lender's is
    unchanged.

- [ ] **Step 1: Write the failing tests** in `walletOffers.test.ts`, with `fakeChain().deps`,
  `keys` and a `Map`-backed `ScanKv`:
  - `walletCreations keeps confirmed transactions paying output 0 to the wallet`: a fake wollet of
    three wallet transactions (confirmed, output 0 the wallet's; unconfirmed, output 0 the
    wallet's; confirmed, output 0 not the wallet's) → only the first.
  - `verifies the fixture creation for its borrower` →
    `offers` `{ [creationTxid]: { role: 'borrower', result: 'verified' } }`.
  - `stores nothing for another key's creation`: the lender's key → `offers` `{}`.
  - `opens a creation once`: a second sync with the same creations calls
    `deps.wasm.openCreationAsBorrower` zero times (wrap it with a counter).
  - `a creation found in a later sync is listed then`: first sync with `[]`, second with the
    creation → listed after the second, and the first saved nothing wrong.
  - `never fetches`: `deps.fetchTx` throws, and the sync still verifies.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm exec vitest run src/privateLending/walletOffers.test.ts`
  Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `walletOffers.ts`, `borrowerScanStoreKey`, `kvBorrowerStore`, and the
  `scan.ts` changes (`candidateRoles` becomes the view-tag check alone).
- [ ] **Step 4: Remove `isOwnCandidate`** from `scan.rs` and the assertions using it in
  `scanning_recognizes_the_fixture_offer`, keeping the view-tag ones.
  Run: `cargo test -p private-lending-wasm && cd web && pnpm build:wasm && pnpm exec tsc -b`
  Expected: PASS and no type errors (nothing in `web/` calls `isOwnCandidate` any more).
- [ ] **Step 5: Run the tests**
  Run: `pnpm exec vitest run src/privateLending/walletOffers.test.ts && pnpm test`
  Expected: PASS.
- [ ] **Step 6: Commit**
  `git add web/src/privateLending crates/private-lending-wasm/src/scan.rs`
  `git commit -m "web: the borrower's offers come from its wallet history, the lender's from the indexer"`

### Task 4: The borrower's pages off the indexer

**Files:**
- Create: `web/src/privateLending/hooks/useBorrowerOffers.ts`
- Modify: `web/src/privateLending/walletOffers.ts` (add `borrowerOffers`), its test
- Modify: `web/src/privateLending/hooks/usePrivateOffers.ts` (lender only; `PrivateOfferItem.candidate: OfferTracking | null`; `openTerms` exported)
- Modify: `web/src/privateLending/offerView.ts`, `web/src/privateLending/hooks/useOfferExecute.ts`
  (`PrivateCandidateDetails` → `OfferTracking`)
- Modify: `web/src/privateLending/hooks/queryKeys.ts` (`privateBorrowerOffersQueryKey`)
- Modify: `web/src/areas/borrow/MyLoansPage.tsx`, `web/src/areas/borrow/repay/RepayPage.tsx`,
  `web/src/areas/borrow/repay/repayEntry.ts` (read `useBorrowerOffers`)

**Interfaces:**
- Consumes: `walkOffer`, `esploraChainReader`, `ChainReader` (Task 2); `walletCreations`,
  `syncBorrowerOffers`, `kvBorrowerStore` (Task 3).
- Produces:
  - `walletOffers.ts`: `export async function borrowerOffers(deps: PrivateFlowDeps, key: LendingKey, store: ScanStore, chain: ChainReader, cache: OpenedOfferCache, terms: (txid: string) => Promise<PrivateOfferTerms | null>): Promise<{ items: PrivateOfferItem[]; syncedHeight: number | null }>`:
    syncs from `walletCreations(deps.wollet)`, then for each verified offer walks it
    (`withVerifiedOffer` on the cache, so nothing is opened twice) and sets `candidate` to the
    walk; an invalid offer gets `candidate: null`. `syncedHeight` is `deps.fetchTipHeight()` taken
    before the walks. Sorted by `compareItems`, which moves from `usePrivateOffers.ts` to
    `offerView.ts` and is exported, so both lists sort alike.
  - `useBorrowerOffers(): UseQueryResult<{ items: PrivateOfferItem[]; syncedHeight: number | null }>`,
    keyed by `privateBorrowerOffersQueryKey(network, owner)`, enabled as `usePrivateOffers` is,
    with `esploraChainReader(deps)`.
  - `usePrivateOffers()` returns `{ lending: PrivateOfferItem[]; syncedHeight: number | null }`.
  - `useOfferExecute`: before building, a borrower item's `candidate` is read again with
    `walkOffer(held.offer, esploraChainReader(deps))`, a lender item's with
    `fetchPrivateCandidate` as now; `requires.find` takes `OfferTracking`. A walk that gives
    `null` builds nothing, as a missing UTXO does now.

- [ ] **Step 1: Write the failing tests** in `walletOffers.test.ts`:
  - `borrowerOffers lists the fixture offer with its walked tracking`: a fake wollet holding the
    fixture creation, `fakeChainReader` heights as in Task 2, `terms` returning `null` → one
    item, role `borrower`, result `verified`, `candidate.status` `active`, `candidate.utxos`
    length 8.
  - `borrowerOffers gives an invalid offer no tracking`: the gate rejects (wrap
    `openCreationAsBorrower` to throw `"address-mismatch: x"`) → item `invalid`, `candidate` `null`,
    and the reader is never asked.
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm exec vitest run src/privateLending/walletOffers.test.ts`
  Expected: FAIL, `borrowerOffers` not exported.
- [ ] **Step 3: Implement** `borrowerOffers` and `useBorrowerOffers`; make `usePrivateOffers`
  lender-only; retype `offerView.ts` and `useOfferExecute.ts`; switch `MyLoansPage` and
  `RepayPage` (`offers.data?.borrowing` → `offers.data?.items`, `ReturnType<typeof
  usePrivateOffers>` → `ReturnType<typeof useBorrowerOffers>`).
- [ ] **Step 4: Run everything**
  Run: `pnpm exec tsc -b && pnpm exec eslint . && pnpm test`
  Expected: clean, PASS.
- [ ] **Step 5: Check in the browser** against testnet with `VITE_API_URL` pointing at an
  address that refuses connections: My loans lists the wallet's offers with their status, an
  active loan shows its installments, and Repay opens. The lender pages show their error.
- [ ] **Step 6: Commit**
  `git add web/src`
  `git commit -m "web: the borrower's pages read their offers from the wallet and the chain"`

### Task 5: Liveness from the chain tip

**Files:**
- Create: `web/src/providers/chainTip/watchTip.ts`, test `watchTip.test.ts`
- Create: `web/src/providers/chainTip/ChainTipWatcher.tsx`
- Modify: `web/src/providers/AppProviders.tsx` (mount it beside `IndexerSubscription`)

**Interfaces:**
- Produces:
  - `export const TIP_POLL_MS = 30_000`
  - `export function watchTip(fetchTip: () => Promise<number>, onNewTip: (height: number) => void, intervalMs?: number): () => void`
    (returns the stop function; polls at once, then every interval; calls back only when the
    height differs from the last one seen; a failed poll is skipped).
  - `ChainTipWatcher`: `watchTip(fetchLatestBlockHeight, …)` while a private-capable wallet is
    ready; on a new tip it invalidates `privateBorrowerOffersQueryKey`'s prefix and the loan
    queries (`privateLoanQueryKey`'s prefix).

- [ ] **Step 1: Write the failing tests** with `vi.useFakeTimers()`: `calls back once per new
  height` (fetches 5, 5, 6 → callbacks `[5, 6]`), `skips a failed poll` (5, reject, 6 → `[5, 6]`),
  `stops` (no fetch after the stop function runs).
- [ ] **Step 2: Run them to see them fail**
  Run: `pnpm exec vitest run src/providers/chainTip/watchTip.test.ts`
  Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `watchTip`, then `ChainTipWatcher`, and mount it.
- [ ] **Step 4: Run everything**
  Run: `pnpm exec tsc -b && pnpm exec eslint . && pnpm test`
  Expected: clean, PASS.
- [ ] **Step 5: Commit**
  `git add web/src/providers`
  `git commit -m "web: the borrower's views refresh on a new chain tip, without the indexer"`

### Task 6: The e2e harness, the docs and testnet

**Files:**
- Modify: `web/scripts/e2e-private-lending.ts`: the borrower's reads of a candidate (around lines
  1687–1760, 2955–2990 and 4146–4153) use `walkOffer(offer, esploraChainReader(deps))` and
  `walletCreations`/`syncBorrowerOffers`; add a `--borrower-without-indexer` flag that gives the
  borrower's steps an API URL that refuses connections.
- Modify: `docs/docs/private-loans/protocol.md` (where it says a dishonest or unavailable indexer
  can prevent progress: the borrower now depends on its wallet's Esplora; lenders and the
  directory still on the indexer), and every page `grep -rln indexer docs/docs` finds that tells
  borrowers they need it.

- [ ] **Step 1: Update the harness**, then run it type-checked: `pnpm exec tsc -p tsconfig.app.json --noEmit`.
- [ ] **Step 2: Run on testnet with the indexer stopped for the borrower**
  Run: `pnpm e2e:private --borrower-without-indexer` (with the usual testnet env)
  Expected: the borrower proposes with a pasted `lk1…` key, sees the acceptance, claims, pays an
  installment and repays (§10, Part A's testnet run).
- [ ] **Step 3: Recover on a fresh browser profile** from the seed alone: My loans lists the same
  offers in the same states.
- [ ] **Step 4: Update the docs**, then `cd docs && pnpm build`.
- [ ] **Step 5: Commit**
  `git add web/scripts docs/docs`
  `git commit -m "docs: the borrower acts without the app indexer; the e2e proves it on testnet"`
