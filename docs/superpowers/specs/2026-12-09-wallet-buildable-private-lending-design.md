# Wallet-buildable private lending: design

Status: draft, 2026-12-09. Revised after review, then for a commitment-derived creation key and a
borrower that needs no app indexer, then (2026-12-10) for the lending key under a manifest wallet
(§7.10). No backward compatibility (§9, decided). Pairs with the ELIP
drafts in the ELIPs checkout (`elip-0205.mediawiki`, untracked, built from PR #41's `41462cf`;
`elip-0206.mediawiki` and `elip-0207.mediawiki`, modified). Read with
[Protocol and privacy](../../docs/private-loans/protocol.md).

## 1. Intent

Two changes, in two parts that can ship separately.

**Part A: the borrower needs no app indexer** (§6). Today the borrower's app finds its offers and
follows its loans through the indexer's candidate list. "A dishonest or unavailable indexer can
still hide data, delay discovery, or prevent progress" (`protocol.md`); for a borrower, prevented
progress can mean a repayment that misses the expiry. Part A has the borrower find its offers in
its own wallet history and follow each loan by walking its spends on Esplora, the chain source its
wallet already uses. It works with today's protocol and can ship first.

**Part B: every transaction can be built by a manifest wallet** (§7). A manifest-driven wallet such
as Jetty takes a Tx Manifest (ELIP-0205) and parameters, picks the coins, builds, blinds and signs
in one call (`processConfidentialTransaction`, ELIP-0207). Two things in the protocol make that
impossible, whatever the manifest format offers:

1. **Values the dApp must compute before the build depend on what only the wallet chooses during
   it.** The offer's ephemeral key, the marker's lender-key pad and the terms' signature all hash
   the creation's first input and the two NFT ids it issues. The installment's ephemeral key
   hashes its first wallet input and the borrower NFT's fresh receive address.
2. **Two outputs are confidential burns** (the carry supply's leftover at the first installment,
   the carries at the full repayment), and ELIP-0205 keeps OP_RETURN outputs explicit, while an
   explicit burn of either amount publishes `R`.

Part B removes both, so that with the ELIP drafts (`blinding.pubkey`, `blinding.ephemeral_key`,
`rangeproof_embed`) every transaction of the loan can be described by a manifest. Two of its
changes, the message frame and the carries' new destination, buy nothing for seed and Jade
builds: they exist so that a manifest wallet can build the same transactions.

## 2. Summary of changes

| Area | Today | Proposed | Buys | Costs |
|---|---|---|---|---|
| Borrower finds its offers (A) | Indexer candidates, matched on `first_input`, NFT ids, nonce | Its wallet history: creations that pay output 0 to its wallet | No app indexer on the borrower's side; doubles as the ownership filter | Relies on a complete wallet sync |
| Borrower's loan state (A) | Indexer `status` and the offer's UTXO list | Walking the loan's spends on Esplora | The borrower can always act, repay included, with the indexer down | More Esplora requests; the tracking moves into the app |
| Offer ephemeral key (B) | Hash of lending key, first input, both NFT ids | Hash of lending key and output 3's commitments | Computable before the wallet picks coins; nothing new on chain or in the indexer | Output 3's blinders must be fresh per build, one transaction only |
| Output 3's blinders (B) | Derived from the shared secret | Drawn at random, learned by rewinding output 3 | Breaks the cycle key → secret → blinders → key | One pinned role leaves `secrets.rs` |
| Marker (B) | 37 bytes, no version | 38 bytes, with a version byte | Explicit versioning | — |
| Terms (B) | v2 with NFT ids; signature binds lender and first input | v3 without NFT ids (64 bytes shorter); signature binds program id, lender and `E` | Signable before the build; creation message limit 2915 → 2968 | Binds one nonce, not one transaction: copies are possible, and are dropped (§7.6) |
| Lender's NFT check (B) | Terms' ids against outputs 0–1; lender NFT's issuance | Ids from outputs 0–1; input 1 issues output 1's asset | Same check, nothing to sign | — |
| Installment ephemeral key (B) | Hash of lending key, loan, first wallet input, NFT receive address | Hash of lending key, loan, output 2's value commitment | Computable before the build; no "fresh first coin" or "fresh NFT address" rules; direct recovery | Output 2's value blinder must stay fresh per build (it is) |
| Leftover carries (B) | Confidential burn at the first installment | Blinded output to the borrower's wallet | No ELIP change for confidential burns | The token sits in the wallet until repayment and gives `R` if ever spent in the clear |
| Carries at full repayment (B) | Confidential burn of `R + 1` | Swept with the leftover, explicit burn of `S` | No confidential burn; a repaid loan leaves no carry output | Needs the leftover coin, with a fallback |
| Range-proof messages (B) | Raw bytes after the 64-byte prefix | ELIP-0205's `LRPM` frame | Matches `rangeproof_embed` | 11 bytes; signed messages 3068 → 3057 |
| Lending key under a manifest wallet (B) | None: it hashes the master blinding key, which Jetty never exposes | ELIP-0207 `getIdentitySharedKey` against a fixed P-256 point of unknown discrete log (§7.10); seed and Jade unchanged | Jetty can borrow and lend; K-2 and K-3 do not arise under it | One seed has one key in Jetty and another in a seed login or Jade; the key is bound to the app's origin |
| Indexer API | Candidates carry `first_input` and both NFT ids for the borrower's scan | Candidates without them; no new field | A smaller API, for lenders only | — |
| Covenants | — | Unchanged | No contract re-review | — |
| Compatibility | — | Clean break (B) | Simpler code | Open loans close before the release |

## 3. Goals, non-goals, anti-goals

**Goals**

- A borrower acts on its offers and loans from its keys, its wallet and Esplora alone; the app
  indexer serves lenders and the directory.
- Every value the dApp puts into a transaction — keys, blinders, covenant parameters, witness
  values, range-proof payloads — is computable before the build from the dApp's own keys, the
  terms, fresh randomness, and outputs already on chain.
- No confidential burn anywhere in the protocol.
- Recovery from the chain stays as it is: the borrower finds its offers, re-reads their terms and
  messages, and rebuilds its loans' debt from its lending key and the chain alone, on any device.
- Seed and Jade keep working as today: the app still builds their transactions, and their lending
  keys do not change.
- A manifest wallet gets a lending key without exposing its master blinding key (§7.10).

**Non-goals**

- Jetty support itself: the manifest, the app's connector, and Jetty implementing the new ELIP
  fields (§12).
- One lending key per seed across wallet types (§7.10, decided).
- Any contract change.
- A two-step build in ELIP-0207 (the dApp acting between coin selection and signing).
- Taking lenders off the indexer: proposals addressed to a lender never touch its wallet, so it
  has to look at every private-lending creation, and the indexer is how it does.

**Anti-goals**

- Weakening any confidentiality the protocol has: amounts, terms, expiry, the lender's identity in
  the marker.
- Making recovery depend on what one browser stored.
- Making the lender's checks weaker than they are.
- New on-chain or indexer fields that exist only so that a party can find its own data.

## 4. Constraints

- `private_lending.simf`, `asset_auth.simf` and `script_auth.simf` stay as they are, so the program
  id (the marker's first 4 bytes) stays too. Nothing below touches a covenant: the installment
  branch checks outputs 0–4 only, the full repayment outputs 0–1 only, and the carry supply's
  `asset_auth` checks only the borrower NFT that authorises the spend. Where the carries' units go
  is the app's choice.
- The shared-secret derivations in `secrets.rs` (view tag, expiry salt, release blinders, and the
  active collateral's, principal's and repayment's blinders) depend only on the shared secret and
  stay as they are. The pending collateral's blinders are the one exception (§7.1).
- A range proof carries a message of at most 3200 bytes at the parameters Elements uses (52
  private bits); ELIP-0205 takes 64 for the asset and its blinder and 11 for the frame, leaving
  3125 for a payload.
- secp256k1-zkp seeds a range proof's randomness from its rewind nonce, value commitment, asset
  generator and header only (`secp256k1_rangeproof_genrand`). Elements passes the output's script
  as `extra_commit`, which enters only the challenge. Any design that lets one nonce, commitment
  and generator appear under two scripts publishes the amount and the blinders (§8).
- The app's Esplora client already has what Part A needs: a transaction's outspends, its raw
  bytes and status, the chain tip, and script-hash history (`web/src/api/esplora/methods.ts`).

## 5. Approaches

### 5.1 The borrower's data source (decided: A)

- **A. Its wallet history and Esplora** (chosen). Offers are the wallet's own transactions;
  loan state follows from walking spends (§6).
- **B. The indexer, as today.** Less code in the app, but the borrower's ability to act, and to
  repay in time, depends on one service it does not run.

### 5.2 Values derived from wallet-chosen data (decided: A)

- **A. The creation key from output 3's own commitments** (chosen). Output 3's blinders are drawn
  at random; its asset generator and value commitment, known before the build and published by
  it, feed the key. Nothing new goes on chain or into the indexer, and the creation and the
  installment derive their keys by one rule (§7.1, §7.3).
- **B. A random salt in the marker.** Equivalent on chain, but the salt is a field whose only
  purpose is the borrower's own recovery: 16 more bytes of marker, and an indexer column and API
  field so that a borrower scanning candidates could match it. Dropped with Part A, which makes
  that scan unnecessary.
- **C. A counter.** Ephemeral key and pad from the lending key and a counter, recovered by scanning
  up to a gap limit. The counter is state, and a reused value has the consequences of §8 with more
  ways to happen.
- **D. A two-step build in ELIP-0207.** No protocol change, but a much larger standard change, and
  every wallet would need a resumable build. Rejected.

### 5.3 The carries' units (decided: A)

- **A. To the borrower's wallet, swept at the full repayment** (chosen). The first installment
  sends the leftover to a blinded wallet output; the full repayment spends it with the carries and
  burns all `S` units explicitly, which reveals nothing, as every loan's supply is `S`.
- **B. Confidential burns via an ELIP change.** Dropped: it changes the meaning of an existing key
  and needs a new capability.
- **C. An unspendable covenant output.** Nothing can ever spend it, so every loan would leave one
  UTXO in every node's set for ever. A's outputs are spendable, which is what lets the repayment
  sweep them. Rejected.

### 5.4 Range-proof messages (decided: A)

- **A. ELIP-0205's frame**: `"LRPM" | version 1 | length u16 LE | payload | CRC-32 LE`, after the
  64-byte prefix. 11 bytes of the 3136 go to the frame.
- **B. Raw bytes after the prefix, as today**, which would need an unframed embed form in the ELIP.

## 6. Part A: the borrower without the app indexer

### 6.1 Finding its offers

Every creation the borrower made spends its coins and pays output 0, the borrower NFT, to its
wallet, so it is in the wallet's transaction history. The borrower's offers are the transactions
in that history whose output 2 is a private-lending marker. For each, the app derives the
ephemeral key from the transaction itself (today: the first input and the NFT ids; under Part B:
output 3's commitments, §7.1), checks it against output 3's nonce, recovers the lender's key from
the pad, and opens the offer through the verification gate as now.

- **Seed and Jade:** the history is LWK's wallet sync, which the app already runs.
- **A manifest wallet:** the dApp derives the wallet's scripts from its public descriptor
  (`getWalletDescriptor`, ELIP-0207) and asks Esplora for their history. For loans still open,
  `getUTXOs` alone finds them: the borrower NFT is in the wallet.
- **It is the ownership filter.** A copy of an offer (§7.2) appears only if it pays the borrower's
  wallet. If it does, it still fails the creation check (its NFTs are not the ones its scripts
  commit to) or does not open, and it is dropped without being listed.

### 6.2 Following a loan

From the creation, the app walks the loan's outputs with Esplora's `outspends`, recognising each
spend by the input it is spent at and the spending transaction's layout, and checking each step
through the same verification as now:

| Output | Spent by | What the next step holds |
|---|---|---|
| Creation output 3 (pending offer) | Acceptance (input 0) or cancellation | Acceptance: 0 the active loan, 1 the principal, 2 the lender NFT |
| The active loan | Installment (input 1), full repayment (input 1) or liquidation (input 0) | Installment: 1 the successor loan, 2 the installment, 3 and 4 the carries |
| The principal (acceptance output 1) | The borrower's claim | — |
| Creation output 4, then each installment's outputs 3 and 4 (the carries) | The next installment, the full repayment, the cancellation (the untouched supply), or nothing after a liquidation | — |

A loan with `k` installments takes about `k + 3` `outspends` calls and the transactions they name.
Spends of deeply confirmed transactions do not change, so their results can be cached.
Liveness comes from polling the chain tip in place of the indexer's event stream.

### 6.3 What stays on a server

- **The directory** of lenders, names and terms: signed off-chain data, served by the indexer as
  now. A borrower who pastes a lender's `lk1…` key, which the app already supports, needs no
  directory at all.
- **Lenders' discovery** of proposals addressed to them: through the indexer's candidates and the
  view tag, as now. Once a lender accepts, the loan is in its own wallet history (the acceptance
  spends its coins and returns the lender NFT to it), so a lender's loan book could follow §6.2
  too; that is left to a later change.

### 6.4 Trust

The app verifies what it reads from Esplora exactly as it verifies the indexer's data today. Esplora
can hide or delay data as the indexer can, but it is the chain source every Liquid wallet uses,
generic and self-hostable, and the borrower's wallet already depends on it.

## 7. Part B: protocol changes for manifest wallets

### 7.1 The creation's ephemeral key and pad

```text
abf_p, vbf_p    fresh random, drawn inside the build
A_p, V_p        output 3's asset generator and value commitment, 33 bytes each, as serialized
ephemeral_sk  = tagged_hash("simplicity-lending/private/v2/ephemeral",      borrower_sk ‖ A_p ‖ V_p)
pad           = tagged_hash("simplicity-lending/private/v2/lender-key-pad", borrower_sk ‖ A_p ‖ V_p)
shared secret = OfferSecrets::for_borrower(ephemeral_sk, lender), as now
PENDING_COLLATERAL_COMMITMENT = the asset-and-amount hash of (A_p, V_p), as the covenant computes it
```

- Output 3's blinders are no longer derived from the shared secret, which would make the
  derivation circular: `PinnedRole::PendingCollateral` leaves `secrets.rs`. Every other value
  derived from the shared secret stays.
- `E = ephemeral_sk·G` is output 3's nonce, as now.
- **Marker version 2**, 38 bytes: program id (4) ‖ version `2` (1) ‖ view tag (1) ‖ encrypted
  lender key (32). Today's 37-byte marker has no version byte, and the program id stays the same,
  so the explicit version is what lets a reader refuse an old or a future marker. A reader decodes
  version 2 only.
- **One draw, one transaction.** The builder draws output 3's blinders itself and accepts none
  from a caller. A build that may have been broadcast is sent again only as its saved bytes (the
  app already saves finalized bytes before the first broadcast and reuses them for retries); any
  new build, for any reason, draws new blinders. Under a manifest wallet the dApp draws them afresh
  for every `processConfidentialTransaction` call and never resubmits them, and the wallet must
  not rebuild a request with other coins, to retry it or to raise its fee (the ELIP-0205 draft
  says so). Reusing them with other coins publishes the collateral amount and its blinders (§8).

Every input to these is in the dApp's hands before the build. The NFT ids reach the covenant's
parameters and the lender-NFT lock through the manifest's references to the issuances, not
through any value the dApp computes.

### 7.2 Terms version 3

- Encoding: version `3` (1) ‖ length (2) ‖ principal asset (32) ‖ principal amount (8) ‖ repayment
  amount (8) ‖ interest bps (2) ‖ expiration height (4) ‖ borrower x-only key (32) ‖ message field
  ‖ signature (64). The NFT ids are gone. The fixed fields before the message field are 89 bytes
  (153 before): 154 bytes with no message, 157 plus the text's length with one.
- Signature: BIP340 by the borrower's lending key over
  `tagged_hash("simplicity-lending/private/v2/offer", program id (4) ‖ lender_pk (32) ‖ E (33,
  compressed) ‖ everything before the signature)`. The network joins the digest when K-3
  (`docs/security/2026-12-09-keys-addresses-and-open-risks.md`) is fixed, as that changes every key.
- **What it binds.** Nothing specific to the creation transaction is known before the wallet
  builds it, so the signature binds the terms to one lender, one program and one nonce `E`, not to
  one transaction; today it covers the creation's first input. The lender, which holds the shared
  secret, can build a second creation with its own coins and NFTs carrying the same marker, `E`
  and signed terms, and anyone can copy the marker and `E` onto a junk transaction. Neither takes
  anything, and neither is listed as the borrower's offer (§6.1).
- **What the lender checks instead of the terms' NFT ids.** Today it rebuilds the scripts from the
  terms' ids, compares those ids with outputs 0 and 1, and checks that input 1 issues a single unit
  of the lender NFT (`creation.rs`). Under version 3 it takes the ids from outputs 0 and 1, checks
  that each holds one unit and that input 1 issues a single unit of output 1's asset, and rebuilds
  the scripts from them; a transaction with other NFTs has other scripts and fails step 3.

### 7.3 The installment's ephemeral key

- `ephemeral_sk = tagged_hash("simplicity-lending/private/v2/installment-ephemeral", borrower_sk ‖
  loan txid ‖ loan vout_le32 ‖ V)`, with `V` output 2's value commitment, 33 bytes as serialized,
  the txid in internal byte order. The same rule as §7.1: the lending key, the anchor, the output's
  own fresh commitment.
- `V` is known before the build: output 2's asset blinder is fixed, as the covenant requires its
  asset commitment to be the repayment asset's, and its value blinder is drawn fresh for every
  build, as now (`PlanBlinders::random`). Both are pinned: the value commitment also fixes
  `D' = D − V`, and so the successor's script.
- Two builds of one step have different `V`, so different keys; a build sent again unchanged
  produces the same bytes. No stored state, no cap, no search.
- This replaces the first wallet input and the NFT receiver's script. The rules that served them
  go: input 2 no longer has to be a principal coin no earlier build used, and output 0 no longer
  has to be a fresh address. The "same amount on a rebuild" rule stays: it protects the
  successor's blinder, which the step fixes.
- Outputs 1 to 4 are pinned, both blinders each. Output 2 is blinded to the lender's key with this
  ephemeral key; outputs 1, 3 and 4 to the lender's and the borrower's keys with the wallet's
  random nonces, as now. In a manifest: `blinding.pubkey`, `blinding.ephemeral_key`, `asset_bf`
  and `value_bf` on output 2; `blinding.pubkey`, `asset_bf` and `value_bf` on outputs 1, 3 and 4.

### 7.4 The carries' units

- **First installment:** the leftover `S − R − 1` goes to a new wallet address as a confidential
  output, in the place of today's burn (output 6). The output count does not change.
- **Full repayment:** spends the carries and the leftover coin and burns their `S` units in one
  explicit `OP_RETURN`, in the place of today's confidential burn (output 3). With no installment
  the carries are the supply itself. If the leftover coin is no longer in the wallet, the carries'
  `R + 1` units go to a new wallet address, blinded, instead: an explicit burn of `R + 1` would
  publish `R`.
- **Cancellation:** unchanged; it burns the untouched supply explicitly. **Liquidation:**
  unchanged; the carries, and the leftover, stay with the borrower.
- The wallet blinds the leftover's output itself, which also satisfies ELIP-0205's rule that a
  transaction spending confidential wallet coins keeps one output only the wallet can open.
- **Coin selection.** `restrictedAssets` stops trailing outputs from carrying the offer's assets
  (`shared.ts`); it is not a coin-selection rule. Coin selection gets its own: no flow selects a
  wallet coin of a carry token, except the full repayment's sweep of its own loan's leftover.

### 7.5 Range-proof messages in the frame

Every message the protocol puts in a range proof moves into ELIP-0205's frame: the creation's
terms (output 3) and the signed messages of the acceptance, each installment and the full
repayment. Readers check the frame's CRC-32 and decode the terms or the message field from its
payload.

| Message | Today | Framed |
|---|---|---|
| Creation message text | 2915 bytes | 2968 bytes (3125 − 157) |
| Signed message text | 3068 bytes | 3057 bytes (3125 − 4 − 64) |

### 7.6 Recovery

- **Offers:** §6.1, with the key from output 3's commitments, read from the creation in the
  wallet's history.
- **Installments:** for the confirmed installment that spent loan output `L`, read output 2's value
  commitment `V`, derive the key, check it against output 2's nonce, and rewind as now.
- Nothing else changes: the successor's blinder comes from the step, and the lender's search for
  the collateral is untouched.

### 7.7 What the lender checks

As now, with four differences: the marker is version 2; the terms are version 3, their signature
checked against the program id and `E`; output 3's blinders come from rewinding output 3, and the
commitments they open to must be output 3's, with `PENDING_COLLATERAL_COMMITMENT` their hash; and
the NFT ids come from the creation's outputs, with input 1's issuance checked against output 1's
asset (§7.2).

### 7.8 The indexer

`find_offer` decodes the version-2 marker only, so the indexer stops recording offers with older
markers. With the borrower off the candidate list (§6.1), the candidates' `first_input` and NFT id
fields serve no one and are removed; lenders keep the nonce, the view tag and the encrypted lender
key. Nothing is added. Whether to reset the testnet database at the release is left to the builder.

### 7.9 What does not change

The covenants and their program id; the shared secret and every value derived from it but the
pending collateral's blinders; the view tag; the expiry's salted hash; the release proof and its
blinder tree; the message signatures' digest (phase ‖ offer id ‖ message field); the acceptance,
claims and liquidation; the directory; the lending key of seed and Jade wallets.

### 7.10 The lending key under a manifest wallet

Seed and Jade keep today's lending key, `tagged_hash("simplicity-lending/lending-key/v1", MBK)`
with the master blinding key read from the session's confidential descriptor
(`LendingKey.fromDescriptor`). A manifest wallet cannot use it: ELIP-0207 returns no descriptor or
key with unblinding capabilities, so the app never learns the MBK. Under a manifest wallet the key
comes from the wallet's SLIP-0017 identity key instead, through ELIP-0207's
`getIdentitySharedKey`:

```
Q           = hash_to_curve(msg = "", DST = "simplicity-lending/lending-key/v2/Q")
              RFC 9380 suite P256_XMD:SHA-256_SSWU_RO_: a P-256 point of unknown discrete log
request     = getIdentitySharedKey {
                identity: origin ‖ "/lending-key", curve: "nist256p1", index: 0,
                theirPublicKey: Q (uncompressed), kdf: "hkdf-sha256", kdfSalt: "", kdfInfo: I }
I           = ASCII lines, LF-separated:
                "simplicity-lending lending key v2"
                "origin " ‖ origin
                "chain " ‖ chain_id
                "account " ‖ account identifier
lending_sk  = sharedKey as a secp256k1 secret key, negated if its public key has odd Y
              (refused if zero or not below the order: negligible, as for the v1 key)
```

The wallet computes `sharedKey = HKDF-SHA256(IKM = x(d·Q), salt = "", info = I, L = 32)`, where
`d` is its SLIP-0017 identity key for the identity URI and index. `origin` is the page's
RFC 6454 origin, `chain_id` the ELIP-0144 chain id of the session, and the account identifier
the session's origin-scoped one (ELIP-0207). The lending key's public form, the x-only key and its
`lk1` text, is the same for every wallet type, so a Jetty lender and a seed or Jade borrower work
together unchanged.

- **Why `Q` has no known discrete log.** With `Q = q·G`, whoever holds `q` computes `q·D` from the
  identity public key `D`, which any page of the origin may read (`getIdentityPublicKey` is a
  session read). Hashing to the curve leaves `q` unknown, so finding `d·Q` from `D` and `Q` is the
  computational Diffie-Hellman problem in P-256. `Q` is a constant in the core, and a known-answer
  test recomputes it from its DST.
- **What `I` commits to.** What ELIP-0207 requires of `kdfInfo`: the protocol, the origin, the
  chain id and the account. Plain lines let the wallet show what it derives, which ELIP-0207 asks
  of it to avoid a blind approval.
- **What it buys under Jetty.** K-2 does not arise: the identity key sits on a hardened path, in
  no descriptor, so a watch-only descriptor gives no lending key. K-3 does not arise: the chain id
  is in `I`, so each network has its own key. Another origin cannot obtain the key, as the wallet
  binds the identity URI to the page's origin.
- **Costs.**
  - A seed used in Jetty and in a seed login or a Jade has two lending keys: two sets of offers and
    loans, two directory identities. Loans made under one are not seen under the other. A seed
    login could in principle compute the Jetty key in software (SLIP-0017 on P-256 from the seed,
    and the account identifier from Jetty's descriptor set for it), but the app does not: this
    is accepted (§13).
  - The key is bound to the origin and the account. Moving the app to another domain changes every
    Jetty user's key, and the offers and loans of the old one become unreadable at the new
    origin; a development origin has keys of its own; another account in the wallet is another
    key.
  - Jetty asks the user on every `getIdentitySharedKey` request (ELIP-0207). The app derives the
    key once per session, so the user approves once per session.
- **Seed and Jade.** Unchanged, so K-2 and K-3 stay open for them. Jade could not follow anyway:
  its `get_identity_shared_key` accepts only `ssh://` and `gpg://` identities, while ELIP-0207
  binds a web page's identity to its `https://` origin, and SLIP-0013/0017 hash the whole URI.
- **In this repo.** The core gets `LendingKey::from_shared_key(&[u8; 32])`, `Q`, the identity
  path and the builder of `I`, with known-answer tests, and a reference computation of the
  wallet's side (SLIP-0017 path, `x(d·Q)`, HKDF) for a test seed, to check a wallet against.
  Calling the wallet belongs to the app's Jetty connector (§12).

## 8. Privacy and security notes

- **Reused output-3 blinders.** Two creations with the same blinders have the same commitments,
  hence the same ephemeral key, nonce, shared secret and asset generator, but other NFTs, so
  another covenant script. Their range proofs then use the same ring nonces under different
  challenges (§4): in each ring the forged values come out identical and only the real one
  differs, which shows every digit of the amount, and the two equations `s = k − e·x` give the
  blinders. Their pads coincide too, giving the XOR of the two lenders' keys when they differ.
  Today this cannot happen, as the key hashes a spent input and freshly issued NFTs; §7.1's rule
  prevents it now.
- **Installment builds.** Different builds of one step have different `V`, so different keys; a
  build sent again unchanged produces identical bytes. This holds only while output 2's value
  blinder is fresh for every build.
- **Copies of an offer** (§7.2) take nothing and are never listed (§6.1).
- **The carry token in the wallet.** Between the first installment and the full repayment, and
  after a liquidation, the wallet holds `S − R − 1` of it, which gives `R`. The wallet keeps it
  blinded and only the sweep spends it; a user who sent it elsewhere in the clear would publish
  `R`.
- **Esplora instead of the indexer** (Part A) tells the Esplora operator which transactions the
  borrower's app follows, as the indexer's operator learns which candidates it fetches today, and
  as the wallet's own sync already tells Esplora its scripts.
- **No forward secrecy, as now.** Anyone who later gets the borrower's lending key re-derives every
  ephemeral key and reads every offer's terms; the same holds for the lender's key and the offers
  addressed to it.

## 9. Compatibility (decided: none)

The owner chose a clean break over a dual path, as when terms version 1 was dropped. Under Part B
only marker version 2 and terms version 3 decode, and only the new derivations exist: the code for
the old ephemeral key, pad, installment key, terms version 2 and unframed messages is removed, not
kept beside the new. Offers and loans opened before the release stop being readable by the app, so
open demo loans should be closed (repaid, cancelled or liquidated) before it, and the release
notes say so. Seed and Jade lending keys, their `lk1` texts and the directory entries signed by
them do not change; a manifest wallet's key is new (§7.10). Part A changes no format and breaks
nothing.

## 10. Testing

**Part A**

- Discovery from the wallet's history: the borrower's offers found with the indexer unreachable;
  a copy paying another wallet never seen; a copy paying the borrower's wallet that fails the
  creation check, or does not open, not listed.
- The chain walk: every transition of §6.2 recognised, including cancellation, liquidation and a
  claimed principal; a malformed spend refused by verification; results of deeply confirmed steps cached.
- A full loan on testnet driven from the borrower's side with the indexer stopped: propose (with a
  pasted `lk1…` key), see the acceptance, claim, pay an installment, repay.

**Part B**

- Known-answer tests for the three derivations, the version-2 marker and terms version 3 (encode,
  decode, sign, verify; a signature over another `E` or another program id failing).
- Output 3's blinders: the builder takes none from outside; two builds draw different ones; a
  resend sends the saved bytes. The lender opens output 3 by rewinding alone.
- `open_as_borrower` on a fixture in the new format; a 37-byte marker and a marker of another
  version skipped; terms version 2 refused; a creation whose NFTs differ from the scripts rejected
  at step 3; input 1 issuing something other than output 1's asset rejected.
- The installment key: recovery from the chain alone; a resend yielding identical output 2 bytes;
  two builds of one step with different keys.
- The frame: CRC mismatch, unknown version and a length past the end all rejected; the limits at
  their edges.
- The first installment: no `OP_RETURN`, the leftover in a wallet output, the output count
  unchanged. The full repayment: with the leftover, one explicit burn of `S`; without an
  installment, the supply burned; without the leftover coin, the carries to a wallet output.
- Coin selection never picks a carry-token coin outside the sweep.
- The parity fixture (`web/scripts/fixtures/private-lending-parity.json`) regenerated; a full loan
  on testnet with one rebuilt installment, and a recovery from the seed alone on a fresh browser.
- The manifest wallet's lending key (§7.10): `Q` recomputed from its DST and on the curve; `I`
  encoded byte for byte; `from_shared_key` giving an even-Y key; the reference computation for a
  test seed, origin, chain id and account giving a pinned lending key; a seed or Jade key
  unchanged by the release.

## 11. Order of work

1. **Part A**, on today's protocol: discovery from the wallet's history, the chain walk, the
   borrower's pages off the indexer. Ships on its own.
2. **Part B**, as one breaking release, best together with the K-3 fix, which changes every key
   anyway:
   1. Core: derivations, marker, terms version 3, frame (`keys.rs`, `marker.rs`, `terms.rs`,
      `message.rs`, `secrets.rs`, `offer.rs`, `creation.rs`, `debt.rs`), removing the old ones as
      each is replaced; the manifest wallet's lending key beside the seed and Jade one (`keys.rs`,
      §7.10).
   2. Wasm bindings and the borrower's discovery (`scan.rs`, `loan.rs`).
   3. Indexer: the version-2 marker; the candidates' borrower-only fields removed.
   4. Web flows: creation, installment, full repayment with the sweep; the coin-selection rule in
      every flow.
   5. Docs: `protocol.md` (terms, marker, keys, limits, carries, the one-draw rule) and the user
      guide's limits.
   6. Fixtures, tests, the testnet run.

## 12. Out of scope: what Jetty still needs

Assuming Jetty implements the manifest-format proposals (`blinding.pubkey`,
`blinding.ephemeral_key`, the `blinding-keys` capability, compound parameter values, the payload
and wallet-only-output rules) and `rangeproof_embed`:

- **The lending key — designed in Part B (§7.10).** What remains is Jetty's side:
  `getIdentitySharedKey` as ELIP-0207 specifies it, and the app's connector calling it once per
  session with §7.10's request. Checked against the reference computation of §10.
- **The compiler — checked, not a blocker.** The repo compiles with SimplicityHL 0.5.0
  (`smplx-sdk 0.0.5`, `CompiledProgram::new(source, args, true)`), Jetty with 0.9.0 (`smplx`
  0.3.0, `new_with_unstable` with every unstable feature and the Elements jet hinter). Compiled
  both ways with the same arguments, `private_lending`, `asset_auth` and `script_auth` gave
  identical CMRs, with debug symbols and without, for two independent argument sets. Debug symbols
  change the CMR, and the repo always includes them, so the manifest sets
  `simplicity_hl.debug_symbols: true`, as Jetty's own lending fixtures do. `asset_auth.simf` and
  `script_auth.simf` are byte for byte the files Jetty's `lending_v3` fixture pins.
- **The manifest** for the private-lending actions: create, accept, cancel, claim principal,
  installment, full repayment, the two claims and liquidation, with pinned `.simf` hashes, the
  computed script hashes with storage leaves, `simplicityhl` witnesses and the review texts.
- **Three coins for the creation's three issuances:** a "split coins" manifest action paying
  several outputs to `"wallet"`, in place of the app's split for seed and Jade.
- **Single-address privacy.** Jetty's wallet has one address, so the release, the change and the
  leftover carries share a script, where the app today gives each a new address. Amounts stay
  hidden; only that link shows. Accepted, unless Jetty gains receive and change chains.
- **Liquidation's lock time needs nothing.** Jetty sets `nLockTime` to the chain tip for any action
  that spends a program, and Simplex then gives the inputs sequence `0xfffffffe`, so the lock time
  is enforced and `check_lock_height(expiry)` passes once the tip reaches the expiry. No
  `lock_time` field is needed in Jetty.
- **The check before broadcast survives.** `processConfidentialTransaction` with
  `broadcast: false` returns the signed transaction (`transactionHex`, ELIP-0207). The app checks
  it as it checks its own builds today, then broadcasts it itself.
- **Not checked:** how Jetty estimates the fee of the installment (about 49,300 weight units, most
  of it witness), and whether it limits the length of a witness value in a request.

## 13. Calls made for the owner, to check

- The borrower off the app indexer: offers from its wallet history, loan state from walking spends
  on Esplora (§6). Owner's choice.
- The creation key from output 3's commitments, with output 3's blinders drawn at random and the
  rule that they serve one transaction only (§7.1). Owner's choice, over a salt.
- A marker version byte (§7.1).
- The program id and `E` as what the terms signature binds (§7.2); the network once K-3 is fixed.
- The installment key from output 2's value commitment (§7.3), suggested in review.
- The carries' units to the wallet, swept at the full repayment with an explicit burn of `S`
  (§5.3, §7.4).
- The candidates' `first_input` and NFT id fields removed from the indexer API (§7.8).
- New tags under `simplicity-lending/private/v2/` for the three derivations and the offer
  signature; the shared-secret tags stay under `v1`.
- Seed and Jade keep the `v1` lending key; only a manifest wallet gets §7.10's, so one seed has two
  keys across wallet types. Owner's choice, after Jade's identity calls proved to accept `ssh://`
  and `gpg://` URIs only, while ELIP-0207 requires the page's `https://` origin.
- §7.10's parameters: `Q` by RFC 9380's `P256_XMD:SHA-256_SSWU_RO_` with DST
  `simplicity-lending/lending-key/v2/Q`; identity `origin ‖ "/lending-key"`, index 0; an empty
  salt; `I` as plain lines committing to the account as ELIP-0207 requires (one key per account),
  so ELIP-0207 needs no change.

## 14. Left to the builder

- How the chain walk caches results and paces its Esplora requests (§6.2).
- Whether lenders' loan books also move to their wallet history (§6.3).
- Whether the indexer's testnet database is reset at Part B's release (§7.8).
- Whether the creation keeps its input order (0 and 1 issue the NFTs, 2 the carry token) or relaxes
  it now that no derivation reads input 0.
