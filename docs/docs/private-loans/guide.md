---
title: Private-loan user guide
description: Use the Liquid testnet demo to propose, accept, repay, cancel, and liquidate confidential loans.
---

# Private-loan user guide

Private loans let a borrower propose a loan to a chosen lender without publishing the loan's assets
and amounts in plaintext on-chain. Both parties verify the terms in their own browsers. This guide
describes the current Liquid testnet demo. Use test wallets and test assets.

The screens in this guide show example lenders and loans, in made-up assets (USDt against L-BTC).
On testnet the pair is TEST against tL-BTC, and the lenders are whoever has published terms.

## Two areas

The app has one area for each role. The landing page at `/` opens both:
**Borrow** and **Open the lender console**, at the top of the page and again under
**If you borrow** and **If you lend**. Each area links to the other at the foot of its pages, so
one wallet can use both. The route decides the area; the app does not remember a role.

![The landing page: Borrow and Open the lender console, over one example loan as everyone else sees it and as its borrower and lender see it.](/img/guide/landing.png)

- **The lender console** (`/lend`) is where a lender publishes terms and runs a book. Its top bar
  has three tabs: **Proposals** (`/lend/proposals`, the proposals addressed to you, with a count
  of those waiting), **Loan book** (`/lend/loans`) and **Profile and terms** (`/lend/profile`,
  your lending key, name and terms). On the right it shows your directory name over your key, the
  wallet's balance and the wallet button. On a narrow screen the bar wraps, and the tabs take a row
  of their own.
- **The borrower app** (`/borrow`) takes a borrower through three steps: **Choose a lender**
  (`/borrow`), **Propose** (`/borrow/<lender key>`) and **My loans** (`/borrow/loans`). On a wide
  screen its top bar shows the steps as tabs, with the wallet's balance on the right. On a phone
  or another screen under 1024 px wide, the bar is compact, with one link, **My loans** or
  **New loan**, and each page says "Step n of 3" over its title.

The balance shows the pair's two assets: the principal asset (TEST on testnet) over the collateral
asset (tL-BTC). It counts the wallet's confirmed coins, and, from the moment the app sends a
transaction, what that transaction pays back to the wallet: its change, and what a claim, a
cancellation or a coin split pays you. Coins someone else sends count once a block confirms them.
While a transaction you sent waits for its confirmation, **Confirming** shows under the balance.
The app spends confirmed coins only, so until then a payment, an acceptance or a proposal that
needs those coins waits. The balance refreshes every minute and when the tab regains focus, and,
while a transaction you sent waits, as soon as the indexer reports a new block. Your cards refresh
with it: once the chain shows your transaction confirmed, its card offers the next action. As a
borrower, **My loans** reads your proposals from your wallet and the chain, and refreshes on each
new block, with or without the indexer.

Once a wallet is connected, the wallet button opens a menu with a **Balance unit** setting:
**tL-BTC** or **tLsats** (Lsats on Liquid). Both areas write every collateral amount in that unit,
the balance included, and the borrower's **You lock** field takes the collateral in it: in tLsats,
0.085 tL-BTC reads 8,500,000 tLsats. Rates stay per 1 tL-BTC in either unit, such as the most
principal per 1 tL-BTC in a lender's terms. The screens in this guide write collateral in L-BTC.

Both areas can be opened before connecting a wallet. The old `/app` routes open the landing page.

## Connect a wallet

Use a Jade wallet configured for Liquid testnet, or choose test-seed login when demo mode is
enabled. Test-seed login is an explicit wallet choice; the release does not embed a seed. Other
wallet connectors can connect but do not support private loans.

For Jade, use a browser with WebSerial support, connect with a data-capable USB cable, select the
device, and unlock it. The deployed app needs HTTPS; localhost can be used for local testing.
Approve the required blinding-key export on the device. Review the amount, asset, and any warnings
on the device for every signing operation.

## Lending keys and the directory

Each wallet has a lending key, derived in the browser. People exchange it as text that starts with
`lk1`, 61 characters long. The app shows a short form for recognition, such as `lk148wm6…dgp3x`;
where a copy button sits beside it, the button copies the whole key. The console's top bar shows
your key in its short form with a copy button, and **Profile and terms** shows it in full under
**Your lending key**, with **Copy key** and **Copy link to propose to you**. Proposals reach a
lender through this key.

![Profile and terms: the lending key in full with Copy key and Copy link to propose to you, the name and terms, and the card borrowers see.](/img/guide/profile.png)

**Copy link to propose to you** copies a link, `<origin>/borrow/lk1…`, that opens a proposal to
your key. Give your clients the key or the link through a channel they already trust.

A lender is listed for borrowers by publishing a display name and terms under **Name and terms** on
the console's **Profile and terms**. The terms are for the pair the app is built for (tL-BTC
collateral and TEST principal on testnet): the lowest APR, the most principal per 1 tL-BTC of
collateral, the shortest and longest term in days, and the smallest and largest principal. The name
and terms are public, and the app signs them together with the lending key, so one form changes
either or both. A name cannot contain the invisible or direction-changing characters that disguise
text, such as U+202E, which shows "evil" as "live", or the zero-width space U+200B; the app removes
them from names published before this rule. **Sign and publish** shows **Profile published** once
the directory has them, and the form opens on the published entry afterwards, with when it was
published beside **Name and terms**. **How borrowers see you** shows the card the borrower app lists
for you.
**Remove from directory**, under **Directory**, removes the entry, after a confirmation of the same
name. Proposals and loans already made are not affected by a removal. The old `/lend/terms` address
opens the profile.

The borrower app lists only lenders whose signed terms verify, each with when the terms were
published and its key in its short form. A lender whose entry does not verify is hidden and only
counted. Anyone can choose a directory name, so a familiar name alone does not authenticate its
owner: before you propose to a lender from the directory, the app asks you to paste the key the
lender gave you through a trusted channel, and checks it against the directory's (see
[Propose](#propose)). The lending key is not a payment address or a recovery phrase. Never share a
seed to exchange lending keys.

For testing both roles, use separate browser profiles with distinct wallets. A proposal to one
lender's key will not appear as a proposal to another lender, even if both wallets have balances.
The borrower app does not list your own key.

## Borrow

1. Fund the borrower with confirmed testnet L-BTC for collateral and fees. Proposing currently needs
   at least **three confirmed collateral-asset coins (UTXOs)**, as well as enough total value. A
   single large coin is not sufficient for the two role-token issuances and collateral, but
   **Split coins** makes enough from it; see [Propose](#propose).
2. Under **Choose a lender**, select **Borrow from \<name>** on your lender's card, or paste the
   key your lender gave you under "Have a key from your lender?" and select **Continue**; see
   [Choose a lender](#choose-a-lender).
3. On **Propose**, if you came from the directory, paste your lender's key into the key check. Then
   enter the principal, the term in days, the collateral, and the APR, each within the lender's
   terms; see [Propose](#propose). You may add a private message to the lender; see [Private
   messages](#private-messages).
4. Select **Lock collateral and send**, check the proposal in the dialog of the same name, and
   approve signing. Wait for confirmation. The proposal then appears under **My loans**, waiting
   for the lender, once your wallet lists the transaction.
5. Once the lender accepts, select **Receive \<amount>** on the loan, such as "Receive 20,000 TEST".
   Acceptance locks the principal for you; it does not immediately turn it into an ordinary wallet
   balance.
6. Obtain enough of the repayment asset and testnet L-BTC for fees, then select **Repay \<amount>**
   on the loan while sufficient time remains. It opens the loan's own page, where you can repay in
   installments or all at once; see [Repay](#repay).

Receive the principal before repaying. The app requires evidence of that claim because repaying in
full burns the role token needed to unlock an unclaimed principal, and the app pays no installment
before the claim either.

To withdraw a proposal the lender has not accepted, select **Cancel and take collateral back** on
it under **My loans**, confirm in the dialog of the same name, and wait for confirmation.
Cancellation returns the collateral, consumes both role tokens, and costs a transaction fee.

### Choose a lender

Choose a lender (`/borrow`) offers two ways to reach a lender. If your lender gave you their key,
paste it under "Have a key from your lender?" and select **Continue**: it opens a proposal to that
key, whether or not the key is in the directory. Otherwise, pick a lender from the **Directory**
below it.

![Choose a lender: the field for a key from your lender, then the lenders in the directory as cards, each with its terms and a button to borrow from it.](/img/guide/choose-a-lender.png)

Each card in the directory shows the lender's name, its key in short form, when its terms were
published, and its four terms: the lowest APR, the most principal per tL-BTC, the term in days,
and the loan size. **Borrow from \<name>** opens a proposal to that lender. The line under
**Directory** counts the lenders shown, and those hidden because their terms don't verify.

**Continue** refuses an empty field, a key that isn't valid, and your own key, and says why under
the field. A lender's link (`/borrow/lk1…`), which the lender copies from **Profile and terms**,
opens the same page as a pasted key.

### Propose

Propose (`/borrow/<lender key>`) opens in one of two ways. From a directory card, the page checks
the lender's key: you paste the key your lender gave you. From a pasted key or a lender's link, the
page shows that key in full and needs no check, because the key came from the lender.

![Propose: the key check, matching the key in the directory, over the four fields of the loan, with the summary, what everyone else sees and Lock collateral and send on the right.](/img/guide/propose.png)

*From the directory.* The title names the lender, with the directory's key in short form under
it, and the key check asks you to paste the key the lender gave you. The field then says one of
these:

- "Matches \<name>'s key in the directory.": the key is the one the directory lists for that name.
  Sending is enabled.
- "This is a different key.": the key is valid, but the directory's lender uses another one.
  Sending is blocked. **Propose to the key you pasted instead** opens a proposal to the key you
  pasted, as if you had pasted it under "Have a key from your lender?".
- "This isn't a valid lending key: a character is probably wrong.": copy the key again from the
  lender's message. Sending is blocked.
- "This is your own key.": you can't propose a loan to yourself. Sending is blocked.
- An empty field: "You haven't checked this key. Anyone can publish the name \<name>. If this isn't
  \<name>'s key, someone else will read your proposal and could accept it." Sending is blocked
  until you tick **Send to the directory's key anyway**, which sends to the directory's key without
  a check. Pasting anything clears the tick.

*From a key.* The page is titled "Propose a loan to this key" and shows the key under "Lender's
key", with what the directory holds of it. If the key has a verified directory entry, the page
shows its name, as the name its owner chose, and applies its published terms for the pair.
Otherwise there are no terms to check against: the page says so and asks you to use the figures
you agreed with your lender. Only the app's own limits then apply: a principal above zero, a term
of 1 to 3,650 whole days, a collateral of at most 2^44 base units, a repayment of at most
2^50 − 2 base units, and interest of at most 655.35 % of the principal. The lender's console marks
such a proposal **No terms published**, or **Pair you do not lend** when the key's entry has no
terms for the pair, or **Your terms do not verify** when its entry does not verify, and the lender
decides on it by hand.

*The loan.* Under **Your loan**, the four fields are **You borrow**, **For** (in days),
**You lock** and **At APR**. Under each, a hint gives the lender's limit: the principal's range,
the term's range in days, the least collateral for the principal you typed ("At least … for this
amount"), and the lowest APR. The form opens at the lender's minimums; without terms it opens
empty, and only the term has a hint. When you change the principal or the term, the collateral
rises to the least for the principal, but never drops below what you typed into it. A field
outside the terms says which term it breaks, and the proposal cannot be sent until every field is
within them. No lender accepts a collateral above 2^44 base units (175,921.86044416 tL-BTC, or
17,592,186,044,416 tLsats) or a repayment above 2^50 − 2 base units, so the form refuses them:
"The collateral is more than a lender can accept: ask for less."

**You lock** and its hint use the Balance unit. In tL-BTC the field takes a decimal amount, such
as 0.085. In tLsats it takes whole sats, with or without commas, such as 8500000 or 8,500,000; a
decimal, or a leading zero as in 0085, is refused: "Enter a whole number of tLsats, with no
decimals: 1 tL-BTC is 100,000,000 tLsats." Switching the unit writes the collateral you typed in
the new unit, for the same amount; text the field refused stays as you typed it, and is read in
the new unit, which shows beside it. If the new unit reads it as an amount, it counts as what you
typed: changing the principal or the term never drops the collateral below it.

On the right, the summary starts "You repay … by …", with the full repayment and the date, then
says how much of it is interest and what the lender keeps of your collateral if you have not repaid
by then. Interest rounds up to the principal's smallest unit, so on a small or short loan the
amounts can make a higher APR than the one you typed: then the summary says which, such as "That's
0.001 TEST of interest: 36.5 % a year, because interest rounds up to 0.001 TEST.", in a warning
when it is half again the APR you typed or more. That is the APR the lender and your loan card will
show. **What everyone else sees** shows what the chain shows of the proposal: that a private
loan was created, at its block, but not its principal or its collateral.

Under the fields, **Private message to \<name> (optional)** carries a message to the lender with
the proposal; from a key, it reads "Private message to the lender (optional)".

*Sending.* **Lock collateral and send** opens a dialog of the same name with the proposal: the
**Lender key**, which you compare with the lender before you sign, the collateral, what you receive
and repay, the interest, and the block the term ends at. While sending is blocked, the line under
the button says what it waits for, such as the lender's key.

*Coins.* A proposal's transaction issues three assets, and Liquid allows one issuance per input,
so it spends at least three confirmed tL-BTC coins: the two smallest issue the role tokens, and
the others pay the collateral and the fee. A faucet pays one coin, and the app's transactions
merge coins, so a wallet can hold too few. Propose then says "A proposal needs 3 confirmed tL-BTC
coins, and your wallet has 1." with **Split coins**, which opens a dialog of the same name: one
transaction from your wallet to itself that makes four small coins of 0.00002 tL-BTC and one with
the rest, at the cost of its fee. Once it is sent, Propose says "Splitting your coins. The form
unlocks when the transaction confirms, in about a minute.", and the form unlocks by itself. The
wallet menu shows the count under **Coins**, with the same **Split coins**, to prepare ahead.

When **You lock** asks for more than your confirmed coins can lock, the field says what the wallet
holds and the most a proposal can lock from it, in the Balance unit: "Your wallet holds 0.0020214
tL-BTC in confirmed coins. You can lock up to 0.0019814 tL-BTC: a proposal needs the rest for its
tokens and its fee." That most is the figure the send checks: lock it, or less, and the button
unlocks. With too few coins, the field names only what the wallet holds, when you typed more.

### My loans

My loans (`/borrow/loans`) shows each of your proposals and loans as a card. Each card shows the
lender's directory name, if its entry verifies, the lender's key in short form, and the loan in one
line, such as "5,000 TEST against 0.085 tL-BTC, at 7 % for 90 days." On a wide screen, totals sit
above the cards: what your running loans still owe, the principal ready to receive, and the
proposals waiting for a lender.

![My loans: the totals over the loans, then a card per loan: a proposal not sent yet, an accepted loan ready to receive, an active loan with what it still owes, and a proposal waiting for its lender.](/img/guide/my-loans.png)

- A proposal waiting for the lender says when you sent it, and offers
  **Cancel and take collateral back**.
- An accepted loan is marked **Ready to receive**. Its card says the principal is locked for you in
  the loan, and by when to repay. That date counts from the proposal's creation, since the term
  does not restart on acceptance; on the term's last day the card gives about what time too, such
  as "by about 17:00 on 2 December 2026". **Receive \<amount>** moves the principal to your wallet.
- An active loan shows what it still owes, a bar of what you have repaid of the whole, the
  collateral its installments released (**Collateral released**) and the collateral it still holds
  (**Still locked**), with **Repay \<amount>**. Its pill says when it is due.
- From the loan's expiry block on, an accepted or active loan's pill reads **Overdue**, such as
  "Overdue by 53 min", and its card says the lender can take the collateral, such as "Overdue: Acme
  Capital can take the collateral now." Until the lender takes it, repaying in full still gives it
  back. **Receive \<amount>** still moves the principal to your wallet, even once the collateral is
  taken.
- A repaid, cancelled or liquidated loan says what became of it in one line, such as "You cancelled
  it. Your 0.085 tL-BTC came back to you."
- A proposal this browser signed shows as **Your new proposal** until your wallet lists it:
  **Not sent**, **Sending** or **Sent**.

A loan with messages also has **Messages (n)**; see [Private messages](#private-messages).

### Repay

**Repay \<amount>** on an active loan opens the loan's own page, `/borrow/loans/<offer>/repay`. On
the left, **This loan so far** shows what you have paid (**Paid so far**), what you still owe
(**Still owed**), and the collateral released so far (**Collateral released**) and still held
(**Collateral left**). On the right, **Your payment** holds the amount, **You pay now**, which
starts at what you still owe, in the repayment asset. **All I owe: \<amount>** puts that amount
back.

![Repay: this loan so far on the left; on the right, an installment typed under You pay now, with the collateral it releases and what is still owed after it.](/img/guide/repay.png)

A pill under the amount says what it pays, and the figures under it follow the amount you type:

- **This is an installment** when you pay less than you owe. The rest stays owed and the loan stays
  open. The installment releases the part of your collateral it pays for: the page shows
  **Collateral released**, **Collateral left after it** and **Still owed after it** for the amount
  you type. My loans then shows how much of the repayment you have paid, such as "300 of 1,100
  TEST repaid", with **Collateral released** and **Still locked**.
- **This repays the loan in full** when you pay all you owe. The collateral the loan still holds
  comes back to you (**Collateral back to you**), and the borrower role token is burned.
- Nothing, or more than you owe, is refused, as is an amount with more decimals than the asset has.

The button names the payment: **Pay \<amount>** for an installment, such as "Pay 300 TEST", or
**Repay \<amount>** for the full repayment. Its transaction runs in the panel, which shows its
progress.

The panel has a **Private message to \<name> (optional)** field for a message to the lender with
the payment.

Each installment is a transaction of its own with its own fee, and the lender claims it
separately. Only you and the lender can read its amount: on chain it is hidden like the loan's
other amounts. The app reads what you have paid from the chain and your wallet alone, so a new
browser or device shows the same figures.

#### Collateral released by installments

The loan keeps collateral in proportion to what it still owes, rounded up: a loan of collateral `C`
and repayment `R` that still owes `d` holds `⌈d·C/R⌉`, and the rest has come back to you. With
20,000 tLsats of collateral against a repayment of 1,100 TEST units, an installment of 366 units
releases 6,654 tLsats, a second of 244 releases 4,436 more, and the full repayment of the last 490
gives back the 8,910 left. The releases always add up to the whole collateral. A small installment
can release nothing when the collateral it pays for rounds to zero; it is still paid, and a later
payment releases what they add up to.

The release goes to a new address of your wallet, in the installment's own transaction, hidden like
the loan's other amounts. The contract checks it: the installment proves on chain that the loan
keeps exactly the collateral its debt calls for, so you cannot take more and the lender cannot keep
more. The proof makes an installment larger than a plain payment, about 50,000 weight units, and its
fee grows with it.

Each loan has its own **carry token**, which its creation issues and its installments pass on: they
carry hidden figures the proof needs from one installment to the next. The app finds them and spends
them for you, with your role token; you never handle them. The full repayment burns them, and so
does a cancellation. A loan takes at most 1,024 installments; after that the form offers only the
full repayment.

Installments are not refunded if the loan is liquidated. Once the term ends, the lender can take
the collateral and keep every installment you paid. So from the loan's expiry block on, the form
takes only the full repayment: "The term has ended: the lender can take the collateral at any time.
Repay in full to get it back."

An installment never pays the whole debt: what you still owe always goes through the full
repayment, which gives back the collateral left.

### How the term is counted

A proposal's term counts whole days, of 1440 blocks each, from the block its creation confirmed in.
The app sets the expiry 60 blocks (about an hour) past the days you chose, so a proposal that
confirms within an hour of being signed counts exactly those days. One that confirms later counts a
day less, and the lender console may flag it as outside the lender's terms. The term does not
restart when the lender accepts.

## Lend

1. Publish your name and terms on the console's **Profile and terms**, as described above.
2. Fund your wallet with the principal asset and testnet L-BTC for fees.
3. Under **Proposals**, the title counts the proposals waiting for you. Each proposal addressed to
   you shows its borrower's key and when it arrived, its principal, collateral, principal per
   tL-BTC (**Per tL-BTC**, rounded up to two decimals when it is not whole), APR and term, and how
   it compares with your terms under **Your terms**: a **Within** badge, or one badge for each
   term it breaks, naming your figure (such as "APR below 6 %" or "Term shorter than 30 days").
   When it cannot be checked, the badge says why: **No terms published**,
   **Your terms do not verify**, **Pair you do not lend** when your published terms are for other
   assets, or **Not checked** when your terms or the app's loan rules could not be loaded. Until
   the proposal's creation is confirmed, the rate, the APR and the term show a dash, and the badge
   says **Not confirmed yet**. The app verifies a proposal before enabling an action. In a window
   narrower than about 1,214 px, such as on a phone or a tablet, each proposal is a card instead of
   a table row: the borrower on top, the figures under the table's labels, and the action, such as
   **Review**, across the bottom.

   ![Proposals: the figures of your book, your published terms, and three proposals with their badges and Review.](/img/guide/proposals.png)

4. Select **Review** on a proposal. It opens the proposal's own page (`/lend/proposals/<offer>`),
   marked "Opened and verified with your key", with the loan's figures, the proposal
   **Against your terms**, term by term beside yours, and **The borrower**, with the borrower's
   full key. Check the amounts, the borrower, and the expiry block, then select **Accept and lend**
   in the **Accept** panel and approve signing; the transaction runs in that panel. A proposal
   outside your terms, or not checked against them, lists why, and **Accept and lend** waits until
   you tick **Accept outside my terms**. Wait for confirmation and indexing. Acceptance is not
   offered once a proposal's expiry has passed. The review shows the borrower's message, if any,
   under **Message from the borrower**, and you may answer under **Private reply (optional)**.

   ![Review: the six figures of the loan, the proposal against your four terms, and the Accept panel with Accept and lend.](/img/guide/review.png)

5. The loan then appears in **Loan book**. Its filters, **Needs attention**, **Active**, **Closed**
   and **All**, list the loans most urgent first. **Lent** shows the principal with the repayment
   under it, **Repaid** what the borrower has repaid with what it still owes under it, and
   **Claimable** what you can claim; **Status** shows when the loan is due. When the borrower pays
   an installment, select **Claim \<amount>**, such as "Claim 300 TEST", to receive it; the lender
   role token comes back to you. **Collateral** shows the collateral the loan still holds, with the
   collateral the installments gave back to the borrower under it ("released"). Once the borrower
   repays the rest, select **Claim \<amount>** on the repaid loan, such as "Claim 1.002 TEST": the
   repayment less the installments you claimed. It receives the repayment and every installment you
   have not claimed, and consumes the lender role token. Its dialog shows the amount under **You
   claim now** before you sign; while the app still reads the loan, the action is named **Claim
   repayment**. A repaid loan is not fully claimed until this separate transaction completes. Each
   of these actions opens a dialog of the same name.
   In a window narrower than about 1,214 px, each loan is a card, as on **Proposals**, with its
   action across the bottom.

   ![Loan book: the figures of your book, the filters, and loans with Liquidate, the claims of a repayment and of an installment, and their messages.](/img/guide/loan-book.png)

6. If the loan remains unpaid past its expiry height, **Liquidate** becomes available. Liquidation
   consumes the lender role token and gives you the collateral the loan still holds, with the
   installments you have not claimed.

The console accepts no proposal whose collateral is above 2^44 base units or whose repayment is
above 2^50 − 2: beyond them the contract's check of each release would not hold. Such a proposal
says that its collateral or its repayment is outside what a lender can accept, and offers no
action.

An installment the borrower built outside this app may not open with your key. **Claimable** then
marks it "amount unknown", and **Repaid** shows what is owed as "at most" the repayment less what
you can read. The claim of the repayment still takes it, and still names what you receive: the
repayment less the installments you claimed; a liquidation leaves it unclaimed. Without its
amount, the console cannot compute the collateral the loan holds, so it searches for it, from the
chain and the offer's secrets alone, in the background: **Collateral** says "computing…" for
about a second, and the liquidation uses what it finds.

The figures at the top of **Proposals** and **Loan book**, marked "Private to you", count the active
loans, the principal lent out, the collateral held, and the loans due within 7 days and overdue;
**Loan book** adds what is ready to claim. These are this wallet's figures, not a market-wide
total. Proposals that cannot be opened or verified, are no longer listed, or use unsupported assets
are excluded. Loading and failed scans are shown explicitly; an error is not a zero balance or
proof that there are no loans.

Liquidation depends on block height, not a price feed. The UI considers expiry passed when the
observed tip is strictly greater than the expiry height. Tip and indexer updates can lag. A borrower
can still claim previously unclaimed principal after liquidation if its principal output remains
unspent and the borrower retains the required role token.

## Private messages

A borrower and a lender can send each other a private message with a loan's transactions. Propose
and Repay each have a **Private message to \<name> (optional)** field, where the name is the
lender's directory name or "the lender", and Review has a **Private reply (optional)** field above
**Accept and lend**. An empty field sends no message. The field counts the text in UTF-8 bytes
against its limit: a Latin letter is 1 byte, a Cyrillic letter 2 and an emoji 4. A text over the
limit is refused before anything is built, and the field says how many bytes it has and how many
fit.

| Message | From | Who reads it | At most |
| --- | --- | --- | --- |
| With the proposal | The borrower | The lender, and the borrower on any device | 2915 bytes |
| With the acceptance | The lender | The borrower; the lender only in the browser that sent it | 3068 bytes |
| With an installment | The borrower | The lender, and the borrower on any device | 3068 bytes |
| With the full repayment | The borrower | The lender; the borrower only in the browser that sent it | 3068 bytes |

A cancellation, a claim and a liquidation carry no message.

Only the two parties can read a loan's messages; on chain they are hidden like its amounts, and a
transaction with a message looks the same as one without. The proposal's and the installments'
messages read again from the sender's wallet on any device. The acceptance's and the full
repayment's do not: their sender reads them again only in the browser that sent them, which keeps
a record of every acceptance, installment and full repayment it sends, with its message. That
record stays in the browser profile after you disconnect, like the saved transactions. A message
you sent from another browser does not show, and the timeline says so: "Messages you sent from
another browser do not show here." The text of a transaction that was discarded and never
broadcast never shows as sent.

The lender reads the borrower's message in the proposal's review. Afterwards, a loan with messages
has a **Messages (n)** link, under **My loans** and in the **Loan book**, which opens its timeline:
each message in chain order with its step (**Proposal**, **Acceptance**, **Installment n** or
**Full repayment**), its sender's lending key, the sender's directory name when its entry
verifies, and "(you)" on your own.

Every message shows the note "A message is not part of the terms, and the contract does not enforce
it." A promise made in a message binds nobody; only the terms do. Messages show as plain text: no
link in one is clickable, and control characters and bidirectional-text controls are removed. The
browser signs the acceptance's, the installments' and the full repayment's messages with your
lending key for that step of that loan; a Jade neither shows nor signs them. A message whose
signature does not verify for its step shows **Unverified**: the other party can read the output
that carries it, and may have moved it there from another step. A message that cannot be decoded
shows "This message could not be read." The proposal's message is the exception: it is part of the
terms the borrower signs, so a proposal whose message cannot be decoded does not open at all, and
the lender never sees it. Anyone who holds your wallet's confidential descriptor can derive your
lending key and read your messages too.

## Expiry does not withdraw a pending offer

The current contract does not enforce an acceptance deadline or a minimum term after funding.
Although the app hides acceptance after expiry, a client outside this UI can accept an uncancelled
pending proposal after expiry and then liquidate it without another borrower signature. It must
still supply the promised principal, which remains claimable by the borrower.

Cancel unwanted pending proposals and confirm the cancellation. Submitting a cancellation alone does
not revoke the proposal: acceptance and cancellation can race to spend the same outputs. This known
contract limitation remains unresolved in the demo. See the [protocol
notes](./protocol.md#expiry-and-review-status) for the review scope.

## Broadcast recovery

If signing succeeds but broadcast fails, the app saves the finalized transaction in this browser and
shows a saved-but-not-broadcast warning. **Broadcast again** resends the same transaction with the
same transaction ID; it does not create or sign another loan. A saved proposal shows under
**My loans** as **Your new proposal**, marked **Not sent**. A saved payment opens on its loan's
Repay page with **Broadcast again** and **Discard**, and the loan's card under **My loans** links
to it with **Broadcast again**. A saved acceptance's row under **Proposals** links to its review
the same way. Any other saved transaction offers **Broadcast again** on its card or row, which
opens its dialog.

A saved proposal that would now count fewer days than you chose, or a saved acceptance whose
proposal's term has passed, is not sent again: the app offers only **Discard** for it. The same
holds for a saved installment once the loan's term has ended. While a saved installment waits, the
app offers no other payment on that loan. After you discard one, or once the app stops tracking one
that never confirmed, the app pays the next installment of that loan from other coins: if the
earlier one did reach the network, a new one from the same coins could reveal both amounts. It also
pays exactly the earlier one's amount, as two installments of the same step with different amounts
would reveal how much collateral each released; for another amount, repay in full. This record
lives in the browser profile too.

Preserve the browser profile and its site data while a transaction needs recovery. A different
profile does not have that local retry record. Check the transaction ID in the explorer if the
network response was ambiguous: failure to receive a response does not prove rejection.

**Discard** removes the local record; it does not revoke a signed transaction, cancel a proposal, or
reverse a broadcast. Discard only when that transaction can no longer be mined, for example because
its inputs have already been spent. After a successful broadcast, allow confirmation and indexing to
finish before attempting another action.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Balances appear but proposals do not | Confirm the network and the wallet's lending key, the lender's key and the creation's confirmation; as a lender, also the indexer's progress. Separate profiles must use the intended distinct wallets. |
| A lender is missing from Choose a lender | The lender has not published terms for this pair, or its entry did not verify. The line under Directory counts hidden lenders. |
| Choose a lender says the directory failed to load | Paste the key your lender gave you and select Continue: proposing to a pasted key needs no directory. The form then has no published terms to check against, so use the figures you agreed. |
| Loading fails or requests are rate-limited | Let the upstream limit recover, then retry the scan. Repeated refreshes can add requests. Check the local indexer/API if running locally. Do not propose again just because a proposal is missing from the list. |
| Lock collateral and send is disabled | From the directory, paste the lender's key or tick Send to the directory's key anyway. Bring every field within the lender's terms, wait for funding confirmation, and check the number of separate confirmed coins and the most **You lock** says your wallet can lock; with too few coins, select Split coins. Refresh wallet balances after new funding. |
| A transaction remains processing | Check its transaction ID and wait for its confirmation; as a lender, allow the indexer to catch up. Keep the saved record until the outcome is known. |
| A proposal fails verification | Do not accept or sign it. A directory match or displayed amount does not override verification failure. |
| Jade is absent from the device chooser | Check the USB data cable, power, browser support, and whether another app holds the device connection. |

The demo has completed several seed-wallet lifecycle and recovery scenarios, plus Jade creation and
lender acceptance. Exact Jade metadata/warning observations and other manual assertions remain
incomplete; this guide does not imply full release or security sign-off.
