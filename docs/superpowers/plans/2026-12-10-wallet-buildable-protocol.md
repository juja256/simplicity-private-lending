# Wallet-Buildable Private Lending Protocol Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every value the app puts into a loan's transactions is computable before the wallet picks
coins, and no transaction has a confidential burn, so that a manifest wallet (ELIP-0205/0207)
could build them all, while seed and Jade keep working through the app; and a manifest wallet has
a lending key of its own, from ELIP-0207's `getIdentitySharedKey`, while seed and Jade keep theirs.

**Architecture:** One breaking release in vertical slices. Each slice changes the core, the wasm,
the Rust contract tests, the parity fixture and the web flows together, so the workspace is green
after every task: the range-proof frame; the creation's version 2 (terms v3, marker v2, the
creation key and pad from output 3's commitments, output 3's blinders drawn by the builder, the
NFT ids from the creation's outputs); the installment key from output 2's value commitment; the
carries' units kept by the wallet and burned explicitly at the full repayment; then the indexer;
then the manifest wallet's lending key, which touches no other task and can run at any point after
Task 1. The covenants and their program id do not change.

**Tech Stack:** Rust (`private-lending-core`, `private-lending-wasm`, `lending-contracts` on
smplx 0.3.1, `lending-indexer` with sqlx/Postgres), wasm-pack, TypeScript, React 19, LWK wasm,
vitest; `simplex test` on regtest.

**Spec:** `docs/superpowers/specs/2026-12-09-wallet-buildable-private-lending-design.md` (§1 Part B,
§2, §4, §5.2–5.4, §7 including §7.10, §8, §9, §10 Part B, §11.2, §13)

**Depends on:** `2026-12-10-borrower-without-indexer.md` (Part A) done first (§11): Task 3 changes
its `walletOffers.ts`.

## Global Constraints

- `private_lending.simf`, `asset_auth.simf`, `script_auth.simf` unchanged; the program id stays
  `9b0d38bb` (§4).
- Every shared-secret derivation in `secrets.rs` stays, the pending collateral's blinders excepted
  (§4, §7.1).
- New tags under `simplicity-lending/private/v2/`: `ephemeral`, `lender-key-pad`,
  `installment-ephemeral`, `offer`. The shared-secret tags stay under `v1` (§13).
- Hashed data: the lending secret key as its 32 bytes; commitments as their 33-byte consensus
  encoding (`elements::encode::serialize` of a confidential `Asset` or `Value`); a txid in internal
  byte order; a vout as `u32` little-endian (§7.1, §7.3).
- Clean break: only marker v2, terms v3, the new derivations and framed messages decode. The old
  code is removed as each piece is replaced, never kept beside it (§9).
- One draw, one transaction: the builder draws output 3's blinders itself and accepts none from a
  caller; a build that may have been broadcast is sent again only as its saved bytes (§7.1).
- Range-proof payloads in ELIP-0205's frame: `"LRPM" | 1 | length u16 LE | payload | CRC-32
  (ISO-HDLC) of the payload, u32 LE`, at most 3125 bytes of payload. Creation message ≤ 2968 bytes,
  signed messages ≤ 3057 (§7.5).
- No confidential burn anywhere (§3).
- The network joins no digest here: that is K-3's change (§7.2), not this plan's.
- Seed and Jade keep `LendingKey::from_master_blinding_key` and its tag
  `simplicity-lending/lending-key/v1`, unchanged (§7.10). The manifest wallet's key (§7.10):
  `Q` = RFC 9380 `P256_XMD:SHA-256_SSWU_RO_` hash to curve of the empty message with DST
  `simplicity-lending/lending-key/v2/Q`, as 65 uncompressed bytes; request
  `identity = origin + "/lending-key"`, `curve = "nist256p1"`, `index = 0`, `kdf = "hkdf-sha256"`,
  `kdfSalt = ""`, `kdfInfo` = the ASCII lines `simplicity-lending lending key v2`,
  `origin <origin>`, `chain <chain_id>`, `account <account identifier>`, joined by LF with no
  trailing LF; the lending secret is the returned 32 bytes, negated if its public key has odd Y.
- Commands: from the root, `cargo test -p private-lending-core -p private-lending-wasm`,
  `cargo clippy --workspace --all-targets --all-features -- -D warnings`; from `crates/contracts`,
  `simplex build` and `simplex test --test-threads 8`; the fixture,
  `WRITE_PARITY_FIXTURE=1 simplex test write_private_lending_parity_fixture`; from `web/`,
  `pnpm build:wasm`, `pnpm test`, `pnpm exec tsc -b`, `pnpm exec eslint .`, `pnpm parity`.

## Review Focus

1. A creation built again after a failure (a Jade that disconnected while signing): the new build
   draws new output-3 blinders and the old PSET is never reused with other coins. Test in Task 3
   (`two_builds_draw_different_output_3_blinders`) and Task 3's web test
   (`NewOffer.build draws a new key each time`).
2. A copy of the borrower's offer that pays the borrower's wallet: dropped by discovery, never
   listed. Test in Task 3 (`a copy of the borrower's offer is not listed`).
3. The full repayment when the leftover carry coin is gone (spent elsewhere, or the wallet not
   synced): the carries' `R + 1` units go to a blinded wallet output, never an explicit burn of
   `R + 1`. Test in Task 5 (`without the leftover coin the carries stay blinded`).
4. Offers made before the release (37-byte markers, terms v2): skipped as not found, never shown
   as errors. Tests in Task 3 (`a_37_byte_marker_is_not_an_offer`) and Task 6
   (`a creation with a version-1 marker is not indexed`).
5. A message at the new limits: 2968 bytes in a proposal and 3057 in a signed message accepted,
   one more refused with `bad-input` naming the limit, and the web form counts to the same limit.
   Tests in Task 2 and Task 3.

---

### Task 1: Land the smplx 0.3.1 bump

The bump was built and checked offline on 2026-12-09 (`smplx-0.3.1-bump.patch`, against
`6230c8a`): every covenant's CMR and the program id are unchanged. The regtest suite, the
indexer's database tests and the wasm32 build were not run then; this task runs them.

**Files:**
- Apply: `smplx-0.3.1-bump.patch` (62 files)
- Modify: the spec's §12, "The compiler" bullet

- [ ] **Step 1: Apply the patch**, saved at the repo root from the 2026-12-09 session.
  Run: `git apply --check smplx-0.3.1-bump.patch && git apply smplx-0.3.1-bump.patch`
  Expected: no output.
- [ ] **Step 2: Install the CLI** the workflows now pin.
  Run: `simplexup --commit d55a985c28e8d2a0062ae6fd046897109a701179 && simplex --version`
  Expected: `0.3.1`.
- [ ] **Step 3: Generate the artifacts and run the regtest suite**
  Run: `cd crates/contracts && simplex build && simplex test --test-threads 8`
  Expected: every test passes, `parity_fixture_verifies_against_the_contract` among them.
- [ ] **Step 4: Run the workspace's tests and lints** with the indexer's database up, as CI sets it.
  Run: `cargo test --workspace && cargo clippy --workspace --all-targets --all-features -- -D warnings`
  Expected: PASS, no warnings.
- [ ] **Step 5: Build the wasm for the web and run its tests**
  Run: `cd web && pnpm build:wasm && pnpm test && pnpm parity`
  Expected: the wasm32 build succeeds; PASS.
- [ ] **Step 6: Update §12** of the spec: the repo now compiles with SimplicityHL 0.10
  (`smplx-std 0.3.1`), the contracts pin debug symbols on (`with_debug_symbols(true)`, since
  simplex turns them on only at verbosity `Debug`), and the program id hashes the `.simf` file as
  written, not simplex's bundle of it.
- [ ] **Step 7: Commit**
  `git add -A && git commit -m "build: smplx 0.3.1 and elements 0.27, covenants unchanged"`

### Task 2: The range-proof frame

**Files:**
- Create: `crates/private-lending-core/src/frame.rs`
- Modify: `crates/private-lending-core/Cargo.toml` (`crc32fast = "1"`), `src/lib.rs`,
  `src/blind.rs` (frame on blinding, unframe on rewinding), `src/message.rs` (limits),
  `src/terms.rs` (`MAX_CREATION_MESSAGE_BYTES` from the frame)
- Modify: `web/src/privateLending/messages.ts` (`MESSAGE_LIMITS` and the comment that derives them)
- Regenerate: `web/scripts/fixtures/private-lending-parity.json`

**Interfaces:**
- Produces:
  - `pub const FRAME_MAGIC: [u8; 4] = *b"LRPM"`, `pub const FRAME_VERSION: u8 = 1`,
    `pub const FRAME_OVERHEAD: usize = 11`, `pub const MAX_FRAME_PAYLOAD: usize = 3125`
  - `pub fn frame(payload: &[u8]) -> Result<Vec<u8>, FrameError>`
  - `pub fn unframe(bytes: &[u8]) -> Result<&[u8], FrameError>`: reads a frame from the start of
    `bytes` and ignores what follows it (a rewound message's zero padding).
  - `pub enum FrameError { TooLong { length: usize }, BadMagic, UnknownVersion(u8), LengthPastEnd, CrcMismatch }`
  - `PinnedBlinding.extra_data` stays the payload: `blind_pset` writes it framed after the 64-byte
    prefix when it is not empty, and nothing after the prefix when it is.
  - `rewind` returns the payload: empty when every byte after the prefix is zero, the frame's
    payload when one is there, `RewindError::Frame(FrameError)` otherwise.
  - `MESSAGE_ROOM` is removed. `MAX_SIGNED_MESSAGE_BYTES = MAX_FRAME_PAYLOAD - 4 - 64` (3057).
    `MAX_CREATION_MESSAGE_BYTES` becomes `MAX_FRAME_PAYLOAD` minus the terms' fixed fields, their
    message field header and signature, a constant expression in `terms.rs`: 2904 until Task 3's
    terms make it 2968.
  - web: `MESSAGE_LIMITS = { creation: 2904, signed: 3057 }`.

- [ ] **Step 1: Write the failing tests** in `frame.rs`:
  - `frame_layout_known_answer`: `frame(b"abc")` is hex `4c52504d010300616263c2412435` (CRC-32 of
    `abc` is `0x352441c2`).
  - `crc_is_iso_hdlc`: the last 4 bytes of `frame(b"123456789")` are `2639f4cb`.
  - `unframe_round_trips_and_ignores_padding`: for payloads of 1 and 3125 bytes,
    `unframe(&[frame(p)?, vec![0; 20]].concat()) == Ok(p)`.
  - `bad_frames_are_refused`: another magic → `BadMagic`; version byte `2` → `UnknownVersion(2)`;
    a declared length past the end → `LengthPastEnd`; one payload byte flipped → `CrcMismatch`;
    `frame` of 3126 bytes → `TooLong { length: 3126 }`.
  - in `blind.rs`, replacing the `MESSAGE_ROOM` assertions: the longest signed message's framed
    extra data is exactly `MAX_FRAME_PAYLOAD + FRAME_OVERHEAD` (3136) bytes and blinds; `rewind`
    returns its payload; an output blinded with empty extra data rewinds to an empty payload.
  - in `message.rs`: `MAX_SIGNED_MESSAGE_BYTES == 3057` and `MAX_CREATION_MESSAGE_BYTES == 2904`.
- [ ] **Step 2: Run them to see them fail**
  Run: `cargo test -p private-lending-core frame`
  Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `frame.rs`, the `blind.rs` and limit changes, and fix every use of
  `MESSAGE_ROOM` in the workspace (`grep -rn MESSAGE_ROOM crates`).
- [ ] **Step 4: Run the core's tests**
  Run: `cargo test -p private-lending-core`
  Expected: PASS.
- [ ] **Step 5: Regenerate the fixture, then run the regtest suite and the wasm's tests**, which
  read it.
  Run: `cd crates/contracts && WRITE_PARITY_FIXTURE=1 simplex test write_private_lending_parity_fixture && simplex test --test-threads 8 && cd ../.. && cargo test -p private-lending-wasm`
  Expected: the fixture is rewritten; PASS.
- [ ] **Step 6: Update the web's limits**, then run it.
  Run: `cd web && pnpm build:wasm && pnpm test && pnpm exec tsc -b && pnpm parity`
  Expected: PASS.
- [ ] **Step 7: Commit**
  `git add crates/private-lending-core web/src/privateLending/messages.ts web/scripts/fixtures`
  `git commit -m "core: range-proof payloads in ELIP-0205's LRPM frame"`

### Task 3: The creation, version 2

§7.1, §7.2 and §7.7, with §6.1's rule for copies. The largest task: the terms, the marker and the
creation key change together, since the terms' signature binds the nonce and the nonce comes from
output 3.

**Files:**
- Core `crates/private-lending-core/src/`: `keys.rs`, `marker.rs`, `terms.rs`, `secrets.rs`,
  `offer.rs`, `creation.rs`, `lib.rs`
- Wasm `crates/private-lending-wasm/src/`: `build.rs`, `open.rs`, `scan.rs`
- Contracts: `crates/contracts/src/programs/private_lending/` (the parameters from an opened
  offer's NFTs), `crates/contracts/tests/private_lending/{setup.rs,offer_creation_flows.rs,release_proof_jets.rs,parity_fixture.rs}`
  (`NewOffer::build` call sites and the fixture's fields)
- Web: `web/src/privateLending/flows/creation.ts`, `web/src/privateLending/messages.ts`,
  `web/src/privateLending/walletOffers.ts` and its test, `web/scripts/check-private-lending-parity.ts`
- Regenerate: the parity fixture

**Interfaces:**
- Core:
  - `pub fn ephemeral_key(borrower: &LendingKey, asset: &confidential::Asset, value: &confidential::Value) -> SecretKey`:
    `tagged_hash("simplicity-lending/private/v2/ephemeral", sk ‖ ser(asset) ‖ ser(value))` as a
    secret key. `borrower_tagged_hash` takes the same two commitments.
  - `Marker::new(program_id: [u8; 4], secrets: &OfferSecrets, lender: &XOnlyPublicKey, borrower: &LendingKey, asset: &confidential::Asset, value: &confidential::Value) -> Marker`;
    `Marker::decrypt_lender_key(&self, borrower: &LendingKey, asset: &confidential::Asset, value: &confidential::Value) -> Option<XOnlyPublicKey>`;
    the pad's tag `"simplicity-lending/private/v2/lender-key-pad"`, same data;
    `pub const MARKER_VERSION: u8 = 2`; `encode(&self) -> [u8; 38]` = program id ‖ `2` ‖ view tag ‖
    encrypted lender key; `decode(bytes: &[u8]) -> Option<Marker>`, `None` unless 38 bytes with
    version 2.
  - `TERMS_VERSION = 3`; `OfferTerms { principal_asset, principal_amount, repayment_amount, interest_rate_bps, loan_expiration_time }`
    (no NFT ids); fixed fields 89 bytes;
    `SignedTerms::sign(terms: OfferTerms, message: Option<Message>, borrower: &LendingKey, program_id: [u8; 4], lender: &XOnlyPublicKey, nonce: &PublicKey) -> SignedTerms`;
    `SignedTerms::verify(&self, program_id: [u8; 4], lender: &XOnlyPublicKey, nonce: &PublicKey) -> Result<(), TermsError>`;
    the digest `tagged_hash("simplicity-lending/private/v2/offer", program_id ‖ lender_pk (32) ‖ nonce (33, compressed) ‖ signed prefix)`.
  - `PinnedRole` loses `PendingCollateral`.
  - `NewOffer::build(borrower: &LendingKey, lender: &XOnlyPublicKey, program_id: [u8; 4], collateral_asset: AssetId, collateral_amount: u64, terms: OfferTerms, message: Option<Message>, rng: &mut (impl RngCore + CryptoRng)) -> Result<NewOffer, OfferError>`:
    draws output 3's asset and value blinders from `rng`, derives the key, the shared secret, the
    marker and the signature from output 3's commitments. `NewOffer` loses `first_input`.
  - `OfferPinned::derive(secrets: &OfferSecrets, pending_collateral: PinnedOutput, terms: &OfferTerms) -> OfferPinned`
    (the active collateral takes the pending one's asset and amount).
  - `FoundOffer` loses `first_input`. `is_own_offer` derives the key from output 3's commitments,
    false when they are not confidential.
  - `OpenedOffer` gains `borrower_nft: AssetId` and `lender_nft: AssetId`, from the creation's
    outputs 0 and 1. Opening verifies the terms with the marker's program id and output 3's nonce,
    takes the pending collateral from the rewound secrets, and refuses (`CollateralMismatch`) unless
    their commitments are output 3's.
  - `check_creation` (both sides): outputs 0 and 1 each hold one explicit unit of the found NFTs,
    and input 1 newly issues exactly one unit of output 1's asset with no reissuance token.
- Wasm:
  - `new OfferTermsInput(principalAsset, principalAmount, repaymentAmount, interestRateBps, loanExpirationTime)`
  - `NewOffer.build(borrower, lenderXOnly, collateralAsset, collateralAmount, terms, message)`, its
    blinders from `thread_rng()`; `NewOffer.contractArguments(borrowerNft: string, lenderNft: string)`;
    `marker()` returns 38 bytes of hex.
  - `OpenedOffer.firstInput()` removed; `borrowerNft()` and `lenderNft()` read the opened offer's NFTs.
- Web:
  - `creation.ts` builds the offer without the first input or the NFT ids, passes the NFT ids to
    `contractArguments`, and its self-check no longer compares a first input.
  - `MESSAGE_LIMITS = { creation: 2968, signed: 3057 }`.
  - `walletOffers.ts`: a creation for which `isOwnCreation` holds but the gate refuses with
    `address-mismatch`, `nft-output-mismatch` or `lender-nft-not-unique` is a copy (§6.1): nothing
    is stored and nothing listed.

- [ ] **Step 1: Write the failing core tests**:
  - `ephemeral_key_known_answer` and `lender_key_pad_known_answer`: each equals a BIP340 tagged
    hash built by hand in the test (`sha256(sha256(tag) ‖ sha256(tag) ‖ data)`, not through
    `tagged_hash`) over the sample's secret key and commitments; then freeze the value's hex as a
    second assertion.
  - `marker_v2_layout`: `encode()` is 38 bytes with byte 4 equal to `2`; `decode` of those bytes
    round-trips; `decode` of 37 bytes and of 38 bytes with byte 4 `3` gives `None`.
  - `a_37_byte_marker_is_not_an_offer`: `find_offer` of a creation whose output 2 carries a
    37-byte payload gives `None`.
  - `terms_v3_known_answer`: the sample's encoding without a message is 154 bytes starting
    `03 00 97`; it signs and verifies; verifying with another program id, another lender or another
    nonce fails (three assertions); decoding the same bytes with the first byte `2` gives
    `UnknownVersion(2)`.
  - `two_builds_draw_different_output_3_blinders`: two `NewOffer::build` with equal arguments and
    `thread_rng()` differ in the pending collateral's blinders, the ephemeral key and the marker.
  - `the_lender_opens_output_3_by_rewinding_alone` and `the_borrower_opens_from_the_transaction`:
    a built, blinded creation opens for both, with the built `pinned.pending_collateral` and the
    NFT ids of outputs 0 and 1.
  - `a_creation_whose_input_1_issues_another_asset_is_refused`: `LenderNftNotUnique`.
  - `the_longest_creation_message_fits`: a message of 2968 bytes builds and its framed terms fit
    the frame; 2969 gives `OfferError::MessageTooLong`.
- [ ] **Step 2: Run them to see them fail**
  Run: `cargo test -p private-lending-core`
  Expected: FAIL to compile on the new signatures.
- [ ] **Step 3: Implement the core**, removing the old derivations, the 37-byte marker, terms v2
  and `PendingCollateral` as each is replaced.
  Run: `cargo test -p private-lending-core`
  Expected: PASS.
- [ ] **Step 4: Update the wasm and the contracts** to the new APIs, and add to
  `offer_creation_flows.rs` `a creation holding other NFTs than its scripts commit to is refused`:
  outputs 0 and 1 swapped for two other freshly issued NFTs → `verify_offer_as_lender` fails on the
  addresses (§7.2: "a transaction with other NFTs has other scripts and fails step 3").
  Regenerate the fixture.
  Run: `cargo build --workspace --all-targets && cd crates/contracts && WRITE_PARITY_FIXTURE=1 simplex test write_private_lending_parity_fixture && simplex test --test-threads 8 && cd ../.. && cargo test -p private-lending-wasm`
  Expected: PASS.
- [ ] **Step 5: Write the failing web tests**:
  - in `walletOffers.test.ts`: `a copy of the borrower's offer is not listed`: the gate throws
    `"address-mismatch: x"` for a creation `isOwnCreation` accepts → `offers` `{}`.
  - in a new `web/src/privateLending/newOffer.test.ts`: `NewOffer.build draws a new key each
    time`: two `wasm.NewOffer.build` calls with the same arguments give two different `marker()`
    values (the pad hashes output 3's fresh commitments). `creation.ts` calls
    `NewOffer.build` inside each build, so a build after a failure never reuses the first one's.
  - in `messages.test.ts`: `MESSAGE_LIMITS` equal the wasm's refusals: 2968 and 3057 accepted,
    one more refused.
- [ ] **Step 6: Implement the web changes**, then run everything.
  Run: `cd web && pnpm build:wasm && pnpm test && pnpm exec tsc -b && pnpm exec eslint . && pnpm parity`
  Expected: PASS.
- [ ] **Step 7: Commit**
  `git add crates web`
  `git commit -m "protocol: creation v2, the key from output 3, terms v3 and a versioned marker"`

### Task 4: The installment key from output 2's value commitment

§7.3 and §7.6.

**Files:**
- Core: `crates/private-lending-core/src/keys.rs`, `src/debt.rs` (its test at line 675)
- Wasm: `crates/private-lending-wasm/src/loan.rs` (`planInstallment`, the borrower's `open`)
- Contracts: `crates/contracts/tests/private_lending/setup.rs` (lines 800 and 1085)
- Web: `web/src/privateLending/flows/installment.ts`, `web/src/privateLending/repayPlan.ts`
  (`installmentRebuildRefusal`), `web/src/simplicity/private-lending/layout.ts`
  (`INSTALLMENT_INPUT`'s comment), their tests

**Interfaces:**
- Core: `pub fn installment_ephemeral_key(borrower: &LendingKey, loan: OutPoint, payment_value: &confidential::Value) -> SecretKey`:
  `tagged_hash("simplicity-lending/private/v2/installment-ephemeral", sk ‖ loan txid ‖ loan vout_le32 ‖ ser(payment_value))`.
- Wasm: `LoanState.planInstallment(amount: bigint, message?: SignedMessage): InstallmentPlan`. The
  borrower's reading of an installment derives the key from output 2's value commitment; inputs 2
  and output 0 no longer enter it.
- Web: `installmentRebuildRefusal(earlier: readonly EarlierInstallment[], amount: bigint): string | undefined`
  keeps the same-amount rule and the refusal of an earlier build that does not read back, and drops
  the first-wallet-input parameter and rule (its comment says why: output 2's fresh value blinder
  now gives the fresh key). The installment's output 0 is a receive address of the wallet as
  before, with no freshness rule.

- [ ] **Step 1: Write the failing tests**:
  - core `installment_key_known_answer`: a hand-built tagged hash, then frozen.
  - wasm `two_plans_of_one_step_have_different_keys`: two `planInstallment` of the same amount
    give different `ephemeralPublicKey()` and different output-2 value commitments.
  - web `repayPlan.test.ts`: `installmentRebuildRefusal` refuses another amount after an earlier
    build of the step and accepts the same amount from another first coin.
  - web `loan.test.ts`: keep `reads an installment back as built before it is signed` and
    `requires the installment's nonce to be the plan's ephemeral key`, updated to the new plan
    signature.
- [ ] **Step 2: Run them to see them fail**
  Run: `cargo test -p private-lending-core installment_key && cargo test -p private-lending-wasm two_plans`
  Expected: FAIL.
- [ ] **Step 3: Implement** the core and the wasm; update the contracts' call sites; regenerate the
  fixture and run the regtest suite (commands of Task 3, Step 4).
  Expected: PASS.
- [ ] **Step 4: Implement the web**, then run it.
  Run: `cd web && pnpm build:wasm && pnpm test && pnpm exec tsc -b && pnpm parity`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add crates web`
  `git commit -m "protocol: the installment's key from its own value commitment"`

### Task 5: The carries' units: kept by the wallet, burned explicitly at the full repayment

§7.4 and §5.3.

**Files:**
- Wasm: `crates/private-lending-wasm/src/loan.rs` (`PlanBlinders`, `InstallmentPlan`, `carrySweep`)
- Contracts: `crates/contracts/src/programs/private_lending/core.rs` (`add_confidential_burn`
  removed; the installment's leftover and the full repayment's sweep), its regtest tests
  (`offer_installment_flows.rs`, `offer_full_repayment_success_flows.rs`, `setup.rs` around 1137)
- Web: create `web/src/privateLending/carrySweep.ts` and its test; modify
  `web/src/privateLending/flows/installment.ts`, `flows/repayment.ts`,
  `web/src/simplicity/private-lending/layout.ts`, `web/src/privateLending/wallet.test.ts`

**Interfaces:**
- Wasm: `PlanBlinders` loses `burn`; `InstallmentPlan.leftover(): bigint` (`0n` past the first
  installment); `InstallmentPlan.leftoverBurn` and `LoanState.carrySweep()` are removed (the flows
  take the carries' amounts from `carries()`).
- Web layout: `INSTALLMENT_OUTPUT.leftover = 6` (renamed from `leftoverBurn`): at the first
  installment, a new change address of the wallet, the carry asset, blinded by the wallet
  (`blinding: { kind: 'fresh', … }`). `REPAYMENT_OUTPUT.carries = 3` (renamed from `carryBurn`).
- Web `carrySweep.ts`:
  - `export type CarrySweepPlan = { kind: 'burn'; leftoverCoin: WalletTxOut | undefined; amount: bigint } | { kind: 'keep'; amount: bigint }`
  - `export function planCarrySweep(carried: bigint, carryAsset: string, walletCoins: readonly WalletTxOut[]): CarrySweepPlan`:
    `carried === CARRY_SUPPLY` (no installment) → `burn`, no coin, `CARRY_SUPPLY`; a wallet coin of
    `carryAsset` holding `CARRY_SUPPLY - carried` → `burn` with that coin, `CARRY_SUPPLY`; else
    `keep`, `carried`.
- Web repayment: output 3 is an explicit `burnScript(deps)` of `CARRY_SUPPLY` units of the carry
  asset, with the leftover coin as an input after the carries, or, for `keep`, a new change
  address of the wallet holding `carried`, blinded by the wallet.

- [ ] **Step 1: Write the failing tests**:
  - `carrySweep.test.ts`: `burns the supply when no installment was paid`, `burns the supply with
    the leftover coin`, `without the leftover coin the carries stay blinded` (`keep`, never `burn`
    of `carried`), `ignores a carry coin of another amount`.
  - `wallet.test.ts`: `selectAssetCoins` and `selectFeeCoins` never return a coin of a carry token
    from a wallet holding one (§7.4's coin-selection rule).
  - contracts: `offer_installment_flows`: the first installment has no `OP_RETURN` output and its
    output 6 is the borrower's, holding `S − R − 1`; the output count is unchanged.
    `offer_full_repayment_success_flows`: with the leftover coin, one explicit burn of `S`; with no
    installment, the supply burned; after the leftover coin has been spent away, the carries go to
    a blinded wallet output and no `OP_RETURN` carries the carry asset.
- [ ] **Step 2: Run them to see them fail**
  Run: `cd web && pnpm exec vitest run src/privateLending/carrySweep.test.ts src/privateLending/wallet.test.ts`
  Expected: FAIL, module not found (and the coin-selection test passing already is fine: it pins
  a rule that holds by construction).
- [ ] **Step 3: Implement** the wasm and the contracts; regenerate the fixture and run the regtest
  suite (commands of Task 3, Step 4).
  Expected: PASS.
- [ ] **Step 4: Implement the web**, then run it.
  Run: `cd web && pnpm build:wasm && pnpm test && pnpm exec tsc -b && pnpm exec eslint . && pnpm parity`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add crates web`
  `git commit -m "protocol: no confidential burn; the wallet keeps the carries' leftover until repayment"`

### Task 6: The indexer

§7.8. The candidates' borrower-only fields go; the NFT ids stay in the database, which the tracker
needs to classify spends. Call made here: the testnet database is reset at the release, since its
older offers no longer decode.

**Files:**
- Create: `crates/indexer/migrations/20261210120000_private_offers_drop_first_input.sql`
  (`ALTER TABLE private_offers DROP COLUMN first_input_txid, DROP COLUMN first_input_vout;`)
- Modify: `crates/indexer/src/models/private_offer.rs`,
  `src/indexer/trackers/private_offers/{core,db}.rs`, `src/api/private_offers/{dto,db}.rs`,
  `crates/indexer/README.md` ("Private lending"), the sqlx offline data
- Modify: `web/src/api/indexer/private.ts` (`privateCandidateSchema` without `first_input`,
  `borrower_nft_asset_id`, `lender_nft_asset_id`), `web/scripts/check-private-lending-parity.ts`,
  `web/scripts/e2e-private-lending.ts` (around line 4146)
- Test: `crates/indexer/tests/{private_offers_indexing.rs,private_offers_api.rs}`

- [ ] **Step 1: Write the failing tests**: `a creation with a version-1 marker is not indexed`
  (`private_offers_indexing.rs`); `candidates carry no borrower fields`: the JSON of a candidate
  has no `first_input`, `borrower_nft_asset_id` or `lender_nft_asset_id` key
  (`private_offers_api.rs`).
- [ ] **Step 2: Run them to see them fail**
  Run: `cargo test -p lending-indexer` (with `DATABASE_URL` as CI sets it)
  Expected: FAIL on the second test.
- [ ] **Step 3: Implement**, add the migration, refresh the offline data.
  Run: `cargo sqlx prepare --workspace -- --all-targets && cargo test -p lending-indexer`
  Expected: PASS.
- [ ] **Step 4: Update the web's schema and scripts**, then run them.
  Run: `cd web && pnpm test && pnpm exec tsc -b && pnpm exec tsc -p tsconfig.app.json --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add crates/indexer web .sqlx`
  `git commit -m "indexer: version-2 markers only; candidates for lenders"`

### Task 7: The manifest wallet's lending key

§7.10. Seed and Jade are untouched; calling the wallet belongs to the Jetty connector (§12), so no
web flow changes. Production code needs no new dependency: `Q` is a constant, and the hash to
curve, SLIP-0010 on nist256p1, SLIP-0017's path and HKDF exist only in the tests, as the reference
computation a wallet is checked against.

**Files:**
- Create: `crates/private-lending-core/src/manifest_key.rs`, `crates/private-lending-core/tests/manifest_lending_key.rs`
- Modify: `crates/private-lending-core/src/lib.rs`, `crates/private-lending-core/src/keys.rs`
  (`LendingKey::from_shared_key`), `crates/private-lending-core/Cargo.toml` (dev-dependencies
  `p256` with `hash2curve` and `ecdh`, `hmac`, `sha2`, `hkdf`)
- Modify: `crates/private-lending-wasm/src/keys.rs`, `crates/private-lending-wasm/src/lib.rs`

**Interfaces:**
- Core:
  - `pub const MANIFEST_Q: [u8; 65]`: `Q`, uncompressed.
  - `pub const MANIFEST_IDENTITY_PATH: &str = "/lending-key"`.
  - `pub fn manifest_identity(origin: &str) -> Result<String, ManifestKeyError>`: `origin` followed
    by the path.
  - `pub fn manifest_kdf_info(origin: &str, chain_id: &str, account: &str) -> Result<Vec<u8>, ManifestKeyError>`:
    the four lines of the Global Constraints.
  - Both refuse an `origin` that is not an RFC 6454 serialized origin of scheme `https` or `http`
    (lowercase scheme and host, no path, no trailing slash, no user part), and a `chain_id` or
    `account` holding a byte outside printable ASCII. A page's `window.location.origin` always
    passes; a hand-typed origin with a slash would silently give another key.
  - `impl LendingKey { pub fn from_shared_key(shared_key: &[u8; 32]) -> Result<LendingKey, ManifestKeyError> }`:
    the 32 bytes as a secret key, negated if its public key has odd Y; an error for zero or a value
    not below the order.
- Wasm:
  - `LendingKey.fromManifestSharedKey(sharedKeyHex: string): LendingKey`: `bad-input` on bad hex,
    a length other than 32, or an invalid scalar.
  - `manifestLendingKeyRequest(origin: string, chainId: string, account: string): ManifestKeyRequest`:
    getters `identity`, `curve`, `theirPublicKey` (130 lowercase hex characters), `index`, `kdf`,
    `kdfSalt`, `kdfInfo` (lowercase hex), as ELIP-0207 names them.

- [ ] **Step 1: Write the failing tests**
  - core `q_is_the_hash_to_curve_of_its_dst`: the test computes RFC 9380's hash to curve of `""`
    under the DST with `p256` and compares it with `MANIFEST_Q`, which starts `0x04`.
  - core `kdf_info_is_the_four_lines`: for `https://app.example`,
    `bip122:1466275836220db2944ca059a3a10ef6` and an account `bip122:…:<scoped id>`, the bytes are
    exactly the four lines joined by `\n`, with none after the last.
  - core `a_non_origin_is_refused`: `https://app.example/`, `https://app.example/x`,
    `https://App.example`, `app.example` and `https://user@app.example` refused by both builders;
    a chain id or an account with `\n` in it refused by `manifest_kdf_info`.
  - core `the_identity_is_the_origin_and_the_path`: `https://app.example/lending-key`.
  - core `a_shared_key_gives_an_even_key`: a shared key whose public key has odd Y gives the
    negated secret with the same x-only key; all-zero bytes and the order's bytes are refused.
  - `tests/manifest_lending_key.rs`, the reference computation:
    - `slip10_nist256p1_matches_its_test_vector`: SLIP-0010's published nist256p1 test vector 1
      (seed `000102030405060708090a0b0c0d0e0f`, chains `m` and `m/0H`) reproduced.
    - `slip13_path_matches_its_example`: SLIP-0013's worked example (index 0,
      `https://satoshi@bitcoin.org/login`) gives the path SLIP-0013 publishes, with purpose `17'`
      in place of `13'` for SLIP-0017.
    - `reference_lending_key_known_answer`: for seed `[0x01; 64]`, origin `https://app.example`,
      the chain id above and a fixed account: SLIP-0017's key `d` for
      `manifest_identity(origin)`, index 0; `x(d·Q)`; HKDF-SHA256 with an empty salt and
      `manifest_kdf_info`; then `from_shared_key`. The x-only key is computed once by hand, then
      frozen.
    - `another_origin_chain_or_account_is_another_key`: each of the three changed alone gives a
      different key.
  - wasm `manifest_request_has_elip_0207_fields`: the getters for the inputs above, `curve`
    `nist256p1`, `index` 0, `kdf` `hkdf-sha256`, `kdfSalt` empty, `theirPublicKey` the hex of
    `MANIFEST_Q`, `kdfInfo` the hex of `manifest_kdf_info`.
  - wasm `manifest_shared_key_matches_the_core`: `fromManifestSharedKey` gives the core's x-only
    key; 31 bytes and non-hex are `bad-input`.
- [ ] **Step 2: Run them to see them fail**
  Run: `cargo test -p private-lending-core manifest && cargo test -p private-lending-wasm manifest`
  Expected: FAIL to compile: `manifest_key` and `from_shared_key` do not exist.
- [ ] **Step 3: Implement** `manifest_key.rs`, `from_shared_key` and the wasm bindings; take
  `MANIFEST_Q`'s bytes from the first run of `q_is_the_hash_to_curve_of_its_dst`.
  Run: `cargo test -p private-lending-core -p private-lending-wasm && cargo clippy --workspace --all-targets --all-features -- -D warnings`
  Expected: PASS, and every seed and Jade key test unchanged.
- [ ] **Step 4: Commit**
  `git add crates/private-lending-core crates/private-lending-wasm Cargo.lock`
  `git commit -m "protocol: the manifest wallet's lending key from its identity shared key"`

When Jetty's `getIdentitySharedKey` exists, its answer for the test seed and inputs must equal the
reference computation's shared key: a mismatch is Jetty's to explain or this task's to fix before
any Jetty user makes an offer.

### Task 8: Docs, testnet and the release note

**Files:**
- Modify: `docs/docs/private-loans/protocol.md` (terms v3, marker v2, the three derivations, the
  limits, the carries, the one-draw rule, and the lending key under a manifest wallet: seed and
  Jade unchanged, one seed with two keys across wallet types, the key bound to the origin), every page `grep -rln '2915\|3068' docs/docs` finds
  (the old message limits), the release notes ("close open demo loans before this release: older
  offers are no longer readable").

- [ ] **Step 1: Update the docs**, then `cd docs && pnpm build`.
- [ ] **Step 2: A full loan on testnet** with the e2e harness (`pnpm e2e:private`), including one
  installment built twice: the first build abandoned before signing, the second broadcast. The
  two builds show different output-2 nonces, and the loan reads back from the chain.
- [ ] **Step 3: Recover from the seed alone** on a fresh browser profile: My loans lists the
  offers and their states, an installment rewinds, the debt is right.
- [ ] **Step 4: Commit**
  `git add docs && git commit -m "docs: the wallet-buildable protocol"`
