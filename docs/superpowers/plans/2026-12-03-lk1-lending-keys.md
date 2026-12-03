# Lending keys as `lk1` strings: implementation plan (plan 1 of 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show, exchange and check lending keys as bech32m `lk1…` strings of the 32-byte x-only key, and remove the 64-bit fingerprint everywhere.

**Architecture:** The wasm crate gains `encodeLendingKey` / `decodeLendingKey` and `LendingKey.keyText()`. The web carries a key's text (`keyText`) wherever it carried its fingerprint, shows it through one `LendingKeyText` component, keys browser storage by the x-only key (migrating sent messages), and takes `lk1` keys in `/borrow/:lenderKey`. The fingerprint is deleted last, once nothing reads it.

**Tech stack:** Rust (`elements` 0.25, `bech32` 0.11, wasm-bindgen), TypeScript, React 19, React Router 7, vitest, idb.

**Spec:** `docs/superpowers/specs/2026-12-02-confidential-lending-redesign-design.md`, sections 5.3, 5.4 (its pure rules only) and 8. The other four plans follow the spec's order of work: tokens, fonts, logo and shared components; the lender console; the borrower app; the landing page and docs.

## Global Constraints

- **Format:** bech32m (BIP350), human-readable part `lk`, payload the 32-byte x-only key: 61 characters, lower case. One prefix for every network.
- **Decoding** accepts all-upper or all-lower case, never mixed. It refuses another prefix, a bech32 (not m) checksum, another payload length, a failed checksum, and 32 bytes that are not a valid x-only key. Errors start with `bad-input:`, like the crate's other errors.
- **The short form** is the first 8 characters, `…`, and the last 5: `lk148wm6…dgp3x`. It is for recognition only. Anything that checks a key compares all 32 bytes.
- **Storage** is keyed by the x-only key in lowercase hex, never by the text and never by a fingerprint.
- **The directory API and the offers keep x-only hex:** nothing on the wire changes.
- **Copy style:** sentence case, plain verbs; the key is "lending key" or "key", never "fingerprint".
- **Where it runs:** Claude Code on the owner's machine, in the repository, on branch `v2/redesign`. Every check runs in place:
  - Web, from `web/`: `pnpm exec vitest run <file>` (all tests: `pnpm test`), `pnpm exec tsc -b`, `pnpm exec eslint <files>`, `pnpm exec prettier --write <files>`.
  - Rust, from the repository root: `cargo test -p private-lending-wasm --lib keys::`, `cargo fmt -p private-lending-wasm`, `cargo clippy -p private-lending-wasm --tests`. The contracts' generated files (`crates/contracts/src/artifacts/`) are already there.
  - Wasm: run `pnpm build:wasm` in `web/` yourself after Task 1 and after Task 7. The web's tests and types read the build.
- **Commits:** on `v2/redesign`, one per task. The message is `<area>: <what changed>` in the repository's style (`wasm: …`, `web: …`, `docs: …`). Never commit `Bob.seed` or the other files that are untracked today.
- **The final test is not part of this plan's run.** It is done afterwards, in the owner's design session (the Claude app, through the desktop app's browser), as described at the end of Task 7.

## Review Focus

1. **A key pasted with whitespace or a line break** (copied from an email): trimmed and accepted. Tested in Task 2.
2. **An all-uppercase key**, as QR codes produce: accepted and shown in lower case. Tested in Tasks 1 and 2.
3. **An old link `/borrow/<64 hex>`** keeps working by redirecting to the `lk1` form. A malformed key goes back to the lender list with a note, without a crash. Tested in Task 5.
4. **Sent messages saved before the upgrade** under the old fingerprint still show for that wallet afterwards. Another wallet's records in the same browser are not picked up. Tested in Task 4.
5. **A Liquid address pasted as a key** (`tlq1…`, `lq1…`) is reported as not a lending key, never treated as a different key. Tested in Task 2.

---

### Task 1: encode and decode `lk1` keys in the wasm crate

**Files:**
- Modify: `crates/private-lending-wasm/Cargo.toml` (add `bech32 = "0.11"`)
- Modify: `crates/private-lending-wasm/src/keys.rs`
- Modify: `crates/private-lending-wasm/src/lib.rs:25` (exports)

**Interfaces:**
- Produces (Rust): `pub fn encode_lending_key(key: &XOnlyPublicKey) -> String`; `pub fn decode_lending_key(text: &str) -> Result<XOnlyPublicKey, String>`.
- Produces (JS): `encodeLendingKey(xOnlyHex: string): string`, which throws `bad-input:` for anything that is not a valid x-only key; `decodeLendingKey(text: string): string`, the x-only key as lowercase hex, or a `bad-input:` throw; `LendingKey.prototype.keyText(): string`.
- `fingerprint()` and `keyFingerprint` stay until Task 7.

- [ ] **Step 1: Write the failing tests** in `keys.rs`'s `tests` module. `TEXT_1` and the rejected strings were computed with an independent bech32m implementation, checked against BIP350's vector `a1lqfn3a`.

```rust
const KEY_1: &str = "a9ddbd65b7c05e2f4317706cd0edd6a139b8b6ad44c0772d9805e87843ae9762";
const TEXT_1: &str = "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x";

#[test]
fn key_text_is_bech32m_of_the_x_only_key() {
    let key = LendingKey::from_master_blinding_key(&encode_hex(&[1; 32])).unwrap();
    assert_eq!(key.x_only_public_key(), KEY_1);
    assert_eq!(key.key_text(), TEXT_1);
    assert_eq!(encode_lending_key_hex(KEY_1).unwrap(), TEXT_1);
    assert_eq!(TEXT_1.len(), 61);
    assert_eq!(decode_lending_key_hex(TEXT_1).unwrap(), KEY_1);
    assert_eq!(decode_lending_key_hex(&TEXT_1.to_uppercase()).unwrap(), KEY_1);
}

#[test]
fn bad_key_texts_are_rejected() {
    let cases = [
        // bech32, not bech32m, of the same key
        "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qm3cd5y",
        // another prefix
        "lq148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qt9kgfe",
        // 31 and 33 bytes
        "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawju5pkrgq",
        "lk1q25am0t9klq9ut6rzacxe58d66snnw9k44zvqaednqz7s7zr46tkynsp4a7",
        // one character changed
        "lk148wm6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3y",
        // mixed case
        "lk148WM6edhcp0z7schwpkdpmwk5yum3d4dgnq8wtvcqh58ssawja3qwdgp3x",
        // x = 0 is not on the curve
        "lk1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqggnytw",
        "",
    ];
    for case in cases {
        let error = decode_lending_key_hex(case).unwrap_err();
        assert!(error.starts_with("bad-input:"), "{case}: {error}");
    }
    assert!(encode_lending_key_hex(&"00".repeat(32)).unwrap_err().starts_with("bad-input:"));
}
```

- [ ] **Step 2: Run them and see them fail**

Run: `cargo test -p private-lending-wasm --lib keys::`
Expected: compile errors, because `key_text`, `encode_lending_key_hex` and `decode_lending_key_hex` are not defined.

- [ ] **Step 3: Implement**
  - In `keys.rs`: `const LENDING_KEY_HRP: &str = "lk";`, and `encode_lending_key` / `decode_lending_key` as in Interfaces.
  - Encode with `bech32::encode_lower::<bech32::Bech32m>`. Decode with `bech32::primitives::decode::CheckedHrpstring::new::<bech32::Bech32m>(text)`; then require `hrp() == Hrp::parse_unchecked("lk")`, collect `byte_iter()` into exactly 32 bytes, and finish with `XOnlyPublicKey::from_slice`.
  - Wasm exports: `#[wasm_bindgen(js_name = encodeLendingKey)] pub fn encode_lending_key_hex(x_only_hex: &str) -> Result<String, String>`, `#[wasm_bindgen(js_name = decodeLendingKey)] pub fn decode_lending_key_hex(text: &str) -> Result<String, String>`, and `#[wasm_bindgen(js_name = keyText)] pub fn key_text(&self) -> String` on `LendingKey`.
  - Export the three from `lib.rs`.

- [ ] **Step 4: Run them and see them pass**

Run: `cargo test -p private-lending-wasm --lib keys::`, then `cargo fmt -p private-lending-wasm` and `cargo clippy -p private-lending-wasm --tests`.
Expected: 8 passed, and clippy prints no warnings.

- [ ] **Step 5: Commit** (`wasm: lending keys as lk1 text`). Then run `pnpm build:wasm` in `web/`, and check that `web/src/wasm/private-lending/private_lending_wasm.d.ts` declares `encodeLendingKey`, `decodeLendingKey` and `keyText`.

---

### Task 2: the pure key rules in the web

**Files:**
- Create: `web/src/privateLending/keyText.ts`
- Test: `web/src/privateLending/keyText.test.ts` (loads the real wasm through `@/test/wasm`)

**Interfaces:**
- Consumes: `decodeLendingKey`, `encodeLendingKey` (Task 1).
- Produces:
  - `shortKeyText(keyText: string): string`.
  - `type KeyCodec = Pick<PrivateLendingWasm, 'encodeLendingKey' | 'decodeLendingKey'>`.
  - `type PastedKey = { state: 'empty' } | { state: 'invalid' } | { state: 'own' } | { state: 'match'; pubkey: string; keyText: string } | { state: 'different'; pubkey: string; keyText: string } | { state: 'valid'; pubkey: string; keyText: string }`.
  - `checkPastedKey(input: string, codec: KeyCodec, expectedPubkey: string | null, ownPubkey: string | undefined): PastedKey`. With `expectedPubkey` null (no directory entry), a valid key that is not the wallet's own is `valid`; with one, it is `match` or `different`. `own` wins over the others.
  - `type RouteKey = { kind: 'key'; pubkey: string; keyText: string } | { kind: 'legacy-hex'; keyText: string } | { kind: 'invalid' }`, and `parseRouteKey(param: string, codec: KeyCodec): RouteKey`.

- [ ] **Step 1: Write the failing tests**, with `KEY_1` and `TEXT_1` from Task 1 and `OTHER = wasm.LendingKey.fromMasterBlindingKey('02'.repeat(32)).keyText()`:
  - `shortKeyText(TEXT_1)` equals `'lk148wm6…dgp3x'`.
  - `checkPastedKey('', …)` and `checkPastedKey('   ', …)` → `empty`.
  - `checkPastedKey('  ' + TEXT_1 + '\n', codec, KEY_1, undefined)` → `{ state: 'match', pubkey: KEY_1, keyText: TEXT_1 }`.
  - `checkPastedKey(TEXT_1.toUpperCase(), codec, KEY_1, undefined)` → `match`, `keyText` in lower case.
  - `checkPastedKey(OTHER, codec, KEY_1, undefined)` → `different`.
  - `checkPastedKey(TEXT_1, codec, null, undefined)` → `valid`.
  - `checkPastedKey(TEXT_1, codec, KEY_1, KEY_1)` → `own`.
  - `checkPastedKey('tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z0z676mna6kdq', …)` → `invalid`; so do `TEXT_1.slice(0, -1) + 'y'` and the mixed-case case from Task 1.
  - `parseRouteKey(TEXT_1, codec)` → `{ kind: 'key', pubkey: KEY_1, keyText: TEXT_1 }`; `parseRouteKey(KEY_1.toUpperCase(), codec)` → `{ kind: 'legacy-hex', keyText: TEXT_1 }`; `parseRouteKey('nope', codec)` and `parseRouteKey('00'.repeat(32), codec)` → `invalid`.

- [ ] **Step 2: Run and see them fail.** Run: `pnpm exec vitest run src/privateLending/keyText.test.ts`. Expected: FAIL, because the module does not exist.

- [ ] **Step 3: Implement `keyText.ts`.** Trim the input; let `codec.decodeLendingKey` decide validity, and treat any throw as `invalid`. Compare x-only keys in lowercase hex. The legacy route form is exactly 64 hex characters in either case.

- [ ] **Step 4: Run and see them pass**, then run `pnpm exec eslint src/privateLending/keyText.ts src/privateLending/keyText.test.ts`.

- [ ] **Step 5: Commit** (`web: the rules of pasted and linked lending keys`).

---

### Task 3: carry key text where the fingerprint was, and one component to show it

**Files:**
- Create: `web/src/components/LendingKeyText.tsx`
- Create: `web/src/privateLending/hooks/useKeyTextOf.ts`
- Delete: `web/src/components/KeyFingerprint.tsx`, `web/src/privateLending/hooks/useFingerprintOf.ts`
- Modify:
  - `web/src/privateLending/hooks/usePrivateFlowDeps.ts` (`LendingKeyIdentity`)
  - `web/src/privateLending/hooks/usePrivateOffers.ts` (`PrivateOfferTerms`, and `deps.wasm.keyFingerprint` → `deps.wasm.encodeLendingKey`)
  - `web/src/privateLending/offerView.ts` (`Counterparty`; delete `groupFingerprint`)
  - `web/src/areas/borrow/useLenders.ts` (`Lender`)
  - `web/src/components/MessageTimeline.tsx` (`sender`)
  - Every render site in the earlier grep: `CreatePrivateOfferModal`, `AcceptPrivateOfferModal`, `PrivateOfferActionShell`, `LoanMessagesModal`, `LoanBookPage`, `LenderLayout`, `ProposalsPage`, `ProfilePage`, `MyLoansPage`, `ProposalPage`, `ChooseLenderPage`
  - The tests that build these objects (`offerView.test.ts` and others that `tsc -b` points to)

**Interfaces:**
- Consumes: `encodeLendingKey`, `LendingKey.keyText()` (Task 1); `shortKeyText` (Task 2).
- Produces:
  - Fields renamed `fingerprint` → `keyText`: `LendingKeyIdentity.keyText`, `PrivateOfferTerms.borrowerKeyText` and `.lenderKeyText`, `Counterparty.keyText`, `Lender.keyText`, and MessageTimeline's `sender.keyText`. Each holds the `lk1` text.
  - `useKeyTextOf(): (pubkey: string) => string | null | undefined`: undefined while the wasm loads, null for a value that is not an x-only key.
  - `LendingKeyText({ keyText, name, full = false, size = 'sm' })`. The short form shows `shortKeyText`; `full` shows all 61 characters, breaking anywhere. `title` is always the full text. A copy button labelled "Copy key" copies the full text. A name, if given, shows first, inside `<bdi>`.

This task adds no new test. Vitest runs `src/**/*.test.ts` in Node, with no DOM and no component testing library, and the component's one rule, `shortKeyText`, is tested in Task 2. The task's checks are `tsc`, the existing suites (which build these objects), the grep below, and the browser check in Task 7.

- [ ] **Step 1: Implement the component and the hook, then rename the fields at every site above.** `ProfilePage`'s "Copy key" copies the `lk1` text, and its explanation says to share "your lending key" rather than "your key fingerprint". Messages that mention a fingerprint (`useDirectory.ts:158`, `ProfilePage.tsx:310`, `LenderLayout.tsx:31`) say "key".

- [ ] **Step 2: Verify**
  - Run `pnpm exec tsc -b`; expected: no errors.
  - Run `pnpm exec vitest run`; expected: everything passes.
  - Run `grep -rn "fingerprint" src --include=*.ts --include=*.tsx | grep -v "src/wasm/" | grep -v -E "scan|sentMessages|queryKeys|offerCache"`; expected: no output.

- [ ] **Step 3: Commit** (`web: lending keys shown as lk1 text`).

---

### Task 4: browser storage by the x-only key, with sent messages migrated

**Files:**
- Modify: `web/src/privateLending/scanStore.ts` (`scanStoreKey(scope, pubkey)`), `web/src/privateLending/scan.ts:34-136` (`ScanStore.get/set(pubkey)`, from `key.xOnlyPublicKey()`), `web/src/privateLending/hooks/usePrivateOffers.ts:122,194-264` (the scope's `owner`), and `web/src/privateLending/hooks/queryKeys.ts` (rename the `fingerprint` parameter to `owner`)
- Modify: `web/src/privateLending/sentMessages.ts`, and its callers `AcceptPrivateOfferModal.tsx:181`, `RepayPrivateOfferModal.tsx:194` and `useLoanMessages.ts:95`
- Create: `web/src/privateLending/legacyFingerprint.ts`
- Test: `web/src/privateLending/sentMessages.test.ts`, `web/src/privateLending/legacyFingerprint.test.ts`

**Interfaces:**
- Produces:
  - `legacyFingerprint(pubkey: string): Promise<string>`: the first 8 bytes, as hex, of SHA-256(SHA-256(tag) ‖ SHA-256(tag) ‖ x), with tag `simplicity-lending/lending-key-fingerprint/v1`, computed with `crypto.subtle`. Used only to migrate.
  - `sentMessagesOf(network: string, owner: string): SentMessages`, where `owner` is the x-only key, lowercase hex.
  - The stored record becomes `SentMessage & { network; owner }`. `DB_VERSION` goes up by one, and the upgrade adds the index `OWNER_INDEX = ['network', 'owner', 'offerTxid']` while keeping the old fingerprint index for the migration.

- [ ] **Step 1: Write the failing tests**
  - `legacyFingerprint(KEY_1)` resolves to `'1aa05299d34bb9f5'` (the value the Rust test pins today).
  - In `sentMessages.test.ts`, replace `freshFingerprint` with fresh owner keys, and add:
    - "finds the records saved under the old fingerprint of its key, and rewrites them". Delete the database (`deleteDB`) and load the module fresh, as the file's `anotherTab` helper does; open `SENT_MESSAGES_DB_NAME` at version 1 with the old schema (object store keyed by `txid`, index `['network', 'fingerprint', 'offerTxid']`) through `idb`, put a record shaped `{ ...installment, txid, network: 'testnet', fingerprint: await legacyFingerprint(KEY_1) }`, and close it. Then `sentMessagesOf('testnet', KEY_1).forOffer(OFFER)` returns it, and the record read back holds `owner: KEY_1` and no `fingerprint`.
    - "does not take another key's old records": a record under the legacy fingerprint of `OTHER` is not returned for `KEY_1`.

- [ ] **Step 2: Run and see them fail.** Run: `pnpm exec vitest run src/privateLending/sentMessages.test.ts src/privateLending/legacyFingerprint.test.ts`.

- [ ] **Step 3: Implement.** `forOffer` reads by `OWNER_INDEX`. On its first call per `(network, owner)` in the page, it also reads the old index under `legacyFingerprint(owner)` and rewrites each record found with `owner` set and `fingerprint` dropped, in one transaction. Scan states and query keys switch to the x-only key with no migration: a scan simply starts again. Update the file's header comment to say so.

- [ ] **Step 4: Verify.** Run the two test files, then `pnpm exec vitest run` and `pnpm exec tsc -b`.

- [ ] **Step 5: Commit** (`web: browser storage by lending key, sent messages carried over`).

---

### Task 5: `lk1` keys in the borrower's route

**Files:**
- Modify: `web/src/constants/routes.ts` (`borrowLenderPath(keyText: string)`), `web/src/areas/borrow/ProposalPage.tsx:285-300`, `web/src/areas/borrow/ChooseLenderPage.tsx:78`

**Interfaces:**
- Consumes: `parseRouteKey` (Task 2), `Lender.keyText` (Task 3).
- Produces: `/borrow/<lk1 text>` as the lender's page; `borrowLenderPath(lender.keyText)`.

- [ ] **Step 1: Write the failing test** in `keyText.test.ts`: `borrowLenderPath(TEXT_1)` equals `'/borrow/' + TEXT_1`. The route rules themselves are `parseRouteKey`'s tests from Task 2.

- [ ] **Step 2: Run and see it fail** (today's `borrowLenderPath` takes hex and the test's import is missing). Run: `pnpm exec vitest run src/privateLending/keyText.test.ts`.

- [ ] **Step 3: Implement.** `ProposalPage` runs `parseRouteKey` on the param:
  - `legacy-hex` → `<Navigate replace to={borrowLenderPath(keyText)} />`;
  - `invalid` → back to the list with the note "That isn't a valid lending key. Choose a lender below.";
  - `key` → find the lender by `pubkey`, as today.

  The own-key and not-listed notes stay as they are. The pasted-key path without a directory entry belongs to plan 4.

- [ ] **Step 4: Verify.** Run the test, `pnpm exec tsc -b`, and `pnpm exec eslint src/constants/routes.ts src/areas/borrow`.

- [ ] **Step 5: Commit** (`web: lending keys in the borrower's links`).

---

### Task 6: the scripts and the docs

**Files:**
- Modify: `web/scripts/e2e/wallet.ts:100-103` (`fingerprintGroups` → delete), and `web/scripts/e2e-private-lending.ts`:
  - lines 299, 868, 4207, 4311 and 4551 print `lk1` text;
  - lines 4232, 4418 and 4433 key the store by `xOnlyPublicKey()`.
- Modify: `web/scripts/demo/demo.spec.ts:83-95,218-314`. It parses `^  lending key (lk1[02-9ac-hj-np-z]{58})$` and expects `shortKeyText(…)` on screen.
- Modify: `web/scripts/check-private-lending-parity.ts:1523-1538,1628-1629`. The identity checks use `xOnlyPublicKey()`, and the freed-key check calls `keyText()`.
- Modify: `README.md`, `web/README.md`, `docs/docs/private-loans/guide.md` (6 places) and `docs/docs/private-loans/protocol.md` (1 place). Each describes the key as its `lk1` text and says the app checks a pasted key in full.

- [ ] **Step 1: Run `grep -rn -i "fingerprint" README.md web/README.md docs/docs web/scripts`** and keep the list as the step's checklist.
- [ ] **Step 2: Change each place.** The `wallets` stage prints `  lending key lk1…` (the full text).
- [ ] **Step 3: Verify**
  - Run `pnpm exec tsc -b`. It covers the scripts through `tsconfig.node.json` / `tsconfig.app.json`; if a script is outside both, run `pnpm exec tsc --noEmit -p tsconfig.app.json`.
  - Repeat the grep; expected: no output except a line that explains the old fingerprint's removal.
- [ ] **Step 4: Run the e2e stages that read keys**, if the regtest stack is up (`docker compose` per `web/README.md`): `pnpm e2e:private` with the `wallets`, `scan` and `directory` stages. Expected: the `wallets` stage prints `  lending key lk1…` for each wallet, and the stages pass. If the stack is not up, say so in the task's report; do not start it unasked.
- [ ] **Step 5: Commit** (`docs, scripts: lending keys as lk1 text`).

---

### Task 7: remove the fingerprint

**Files:**
- Modify: `crates/private-lending-wasm/src/keys.rs`. Delete `FINGERPRINT_TAG`, `fn fingerprint`, `LendingKey::fingerprint`, `key_fingerprint` and the test `fingerprint_is_the_tagged_hash_prefix`.
- Modify: `crates/private-lending-wasm/src/lib.rs:25`.

- [ ] **Step 1: Delete them, then run** `cargo test -p private-lending-wasm --lib keys::` and `cargo clippy -p private-lending-wasm --tests`. Expected: 7 passed, no warnings.
- [ ] **Step 2: Run `pnpm build:wasm`**, then run `pnpm exec tsc -b` and `pnpm exec vitest run`. Expected: no errors, all tests pass. A remaining reader of `fingerprint()` or `keyFingerprint` fails `tsc` here.
- [ ] **Step 3: Run `grep -rn -E "keyFingerprint|\.fingerprint\(" web/src web/scripts crates`**. Expected: no output.
- [ ] **Step 4: Commit** (`wasm: the 64-bit fingerprint goes`).
- [ ] **Step 5: Stop and hand over.** Tell the owner the branch is ready for the final test, with the commit range. The test itself happens in the owner's design session, which checks, on the owner's `pnpm dev`:
  - the lender header and Profile show the short `lk1` key;
  - Profile's "Copy key" copies the full 61 characters;
  - the borrower's lender list links to `/borrow/lk1…`;
  - an old `/borrow/<hex>` link redirects to it;
  - `/borrow/nope` returns to the list with the note;
  - the console shows no errors.
