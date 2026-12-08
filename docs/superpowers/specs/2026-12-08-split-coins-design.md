# Split coins: design

Battle test finding F1 (`docs/superpowers/handoff/2026-12-08-battle-test-findings.md`).

## Intent

A proposal's transaction issues three assets (the borrower's token, the lender's token, the carry
supply), and Liquid allows one issuance per input, so it needs three confirmed tL-BTC coins
(`CREATION_MIN_COINS`, `pickCreationCoins` in `web/src/privateLending/wallet.ts`). The app's own
transactions merge coins, and a faucet pays one, so a borrower gets stuck with "Send part of your
balance to your own address to split it" and no way to do that here. A demo user must never be
stuck: the app splits the coins itself, when asked, in one transaction to the wallet's own
addresses.

## Goals

- From Propose's coin notice, one action ("Split coins") gets the wallet enough coins to propose,
  and the form unlocks by itself once that transaction confirms.
- The same action in the wallet menu, to prepare ahead.
- Works with every wallet that can use private loans, seed and Jade (`isPrivateCapable`), and
  signs through `WalletConnector.signPset` like every other transaction. Humid and SideSwap can't
  propose, so they never need it.

## Non-goals

- Sending anywhere else. The app is not a wallet: no address field, no amount field.
- Splitting automatically inside other flows (option 2 of the discussion).
- Choosing coins by hand; splitting the principal asset (only proposals need several coins, and
  only of tL-BTC).

## Anti-goals

- Any output not to the wallet itself, apart from the fee. Checked before signing, not assumed.
- A split the user didn't sign for.

## Approaches (decided: 1)

1. **Split where it's needed** (chosen): a "Split coins" action on Propose's notice and in the
   wallet menu; one extra transaction and about a minute's wait, only when needed.
2. Prevent it: every app transaction leaves its change in two coins while the wallet holds fewer
   than three. No extra step, but it touches every flow's builder and still fails a faucet
   wallet's first proposal.
3. Both.

## The transaction

- **Shape (my call):** four small coins of 2,000 sats each, plus one coin with the rest after the
  fee. The two smallest coins issue a proposal's tokens and the largest pays its collateral
  (`pickCreationCoins`), so after a proposal the wallet still holds two small coins and its change,
  three coins, and can propose again without splitting.
- **Inputs (my call):** the wallet's confirmed tL-BTC coins, largest first, as few as cover the
  outputs and the fee.
- **Outputs:** to new addresses on the wallet's change chain (`AddressCursor`), so the receive
  address the wallet button shows stays the user's to share, and Jade can show them as the
  wallet's own; blinded locally, as seed and Jade transactions are.
- **Fee:** the current rate (`useFeeRate`), as the other flows.
- **Before signing:** the app checks the built PSET (as `inspectPset` lets it) and refuses unless
  every output other than the fee pays one of the wallet's own scripts and the only value leaving
  the wallet is the fee.
- **Refused, with the reason:** no confirmed tL-BTC coin; or the balance can't cover four small
  coins, a fee and a remainder of at least 2,000 sats. The message links "Get test assets".

## Where it shows

- **Propose:** when `creationCoinsProblem` (`web/src/areas/borrow/ProposalPage.tsx`) finds fewer
  than three coins, the notice reads "A proposal needs 3 confirmed tL-BTC coins, and your wallet
  has 2." with a "Split coins" button. The other coin problem (coins that can't pay the
  collateral) stays as it is. Once a split is sent: "Splitting your coins. The form unlocks when
  the transaction confirms, in about a minute." The page re-checks the coins as the wallet
  refreshes; no reload.
- **Wallet menu** (`web/src/components/WalletButton.tsx`): under "Balance unit", "Coins" with the
  count of confirmed tL-BTC coins and a "Split coins" button.
- **The dialog**, titled "Split coins": coins now and after ("2 coins now, 6 after: 4 of
  0.00002 tL-BTC and 1 of 0.0018 tL-BTC"), the fee, "Everything stays in your wallet except the
  fee.", and what is public: "A transaction from your wallet to itself. Not the amounts." Button
  "Split coins"; the same progress, pending and "Broadcast again" handling as the other private
  transactions (`PrivateTxShell`, `usePrivateTxAction`); done: "Coins split. They count once
  confirmed, in about a minute."
- Amounts follow the Balance unit setting, and every rule of the redesign applies (amount rule,
  sentence case, 44 px targets, both themes, phone and desktop).

## Testing

- Unit tests for the pure rules: the split's plan (inputs, the four small coins, the remainder,
  the fee) and its refusals; the pre-signing check, which refuses a PSET with any output not the
  wallet's.
- On testnet: the e2e borrower wallet, now at 2 coins, splits from Propose's notice, then sends
  proposal C (battle test step D9). A split from the wallet menu with Jade if one is at hand.

## Left to the builder

The file layout (a `flows/splitCoins.ts` beside the other flows is the obvious place), how the
PSET is built (`buildPset` as the other flows, or LWK's `TxBuilder` if it serves every connector),
and how Jade is told the outputs are the wallet's (BIP32 derivations on the outputs).
