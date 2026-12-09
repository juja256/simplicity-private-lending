// The scripted testnet demo of both areas (`pnpm demo:testnet`, see `web/README.md`): the lender
// console and the borrower app, each in its own browser context with one of the e2e's seed
// wallets, through a whole loan on Liquid testnet, with a private message each way, repaid in an
// installment that releases part of the collateral and the rest, and a short one that the lender
// liquidates. It broadcasts real testnet
// transactions and waits for their blocks, so one run takes about 20 minutes. Screenshots of every
// page of both areas go to `.demo-output/` (git-ignored).
/// <reference lib="dom" />
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { expect, type Locator, type Page, test } from '@playwright/test'

import { releaseForPayment } from '@/privateLending/collateralFigures'
import { shortKeyText } from '@/privateLending/keyText'
import { PERCENT_DECIMALS, unitsFromDecimal, unitsToDecimal } from '@/privateLending/lenderTerms'
import { MESSAGE_LIMITS, MESSAGE_NOTE, messageBytes } from '@/privateLending/messages'
import { formatCollateralUnits, formatPrincipalUnits } from '@/utils/decimalText'

import { loadEnv, TESTNET_PAIR, webRoot } from '../e2e/env'
import { getRecord, removeRecord } from '../e2e/state'
import { connectSeedWallet } from './wallet'

const OUTPUT = path.join(webRoot, '.demo-output')

const MINUTE = 60_000
/** A transaction's first confirmation, then the indexer and the app's scan: a few blocks. */
const CHAIN_TIMEOUT = 20 * MINUTE

const { collateralAsset: COLLATERAL, principalAsset: PRINCIPAL } = TESTNET_PAIR

const LENDER_NAME = 'E2E Lender'

/** The `directory` stage's terms (`e2eTermsForm`), by their fields on the profile. */
const TERMS: [label: string, value: string][] = [
  ['Lowest APR', '10'],
  [`Most principal per 1 ${COLLATERAL.symbol}`, '10000'],
  ['Shortest term', '1'],
  ['Longest term', '30'],
  ['Smallest principal', '0.1'],
  ['Largest principal', '100'],
]

/** The value of a field of `TERMS`. */
function termOf(label: string): string {
  const value = TERMS.find(([name]) => name === label)?.[1]
  if (value === undefined) throw new Error(`no term ${label}`)
  return value
}

/** The borrower's message with its proposal, which the lender reads in the review. */
const PROPOSAL_MESSAGE = 'Hello from the demo borrower: I will repay in two parts.'
/** The lender's answer in its acceptance, which only the borrower reads. */
const ACCEPTANCE_MESSAGE = 'Accepted. Two parts suit me: claim the principal when you are ready.'

/** The short proposal's collateral in the app: the e2e amount (`scripts/e2e/env.ts`). */
const SHORT_COLLATERAL = `${formatCollateralUnits(20_000n, COLLATERAL.decimals)} ${COLLATERAL.symbol}`

type Wallet = 'borrower' | 'lender'

/**
 * Runs `pnpm e2e:private <stage>`, with the app's esplora (`DEMO_ESPLORA_URL`, as the config
 * gives the dev server), logged to `.demo-output/e2e-<stage>.log`; returns its output.
 */
function runE2e(stage: string): Promise<string> {
  const log = path.join(OUTPUT, `e2e-${stage}.log`)
  const esplora = process.env.DEMO_ESPLORA_URL
  const env = esplora ? { ...process.env, VITE_ESPLORA_BASE_URL: esplora } : process.env
  return new Promise((resolve, reject) => {
    const child = spawn('pnpm', ['e2e:private', stage], { cwd: webRoot, env })
    let output = ''
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.on('error', reject)
    child.on('close', code => {
      fs.writeFileSync(log, output)
      if (code === 0) resolve(output)
      else reject(new Error(`pnpm e2e:private ${stage} exited ${code} (${log}):\n${output}`))
    })
  })
}

/** Each wallet's lending key as the `wallets` stage prints it: its whole `lk1` text. */
function lendingKeysOf(walletsOutput: string): Record<Wallet, string> {
  const found: Partial<Record<Wallet, string>> = {}
  let wallet: Wallet | undefined
  for (const line of walletsOutput.split('\n')) {
    if (line === 'borrower' || line === 'lender') wallet = line
    const key = /^ {2}lending key (lk1[02-9ac-hj-np-z]{58})$/.exec(line)
    if (key && wallet) found[wallet] = key[1]
  }
  if (!found.borrower || !found.lender) throw new Error('the wallets stage printed no lending keys')
  return { borrower: found.borrower, lender: found.lender }
}

/**
 * A full-page screenshot `name`, with animations finished first: a modal checked right after it
 * opened may still be fading in, and would show half transparent over the page.
 */
async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({
    path: path.join(OUTPUT, `${name}.png`),
    fullPage: true,
    animations: 'disabled',
  })
}

/**
 * A principal amount as the app writes it, grouped, whole without decimals and any other with two
 * at least: `"5 TEST"`, `"0.05 TEST"`, `"0.10 TEST"`.
 */
function principalText(units: bigint): string {
  return `${formatPrincipalUnits(units, PRINCIPAL.decimals)} ${PRINCIPAL.symbol}`
}

/**
 * A collateral amount as the app writes it, in the whole coin (the app's default denomination),
 * grouped and without trailing zeros: `"0.00000495 tL-BTC"`.
 */
function collateralText(units: bigint): string {
  return `${formatCollateralUnits(units, COLLATERAL.decimals)} ${COLLATERAL.symbol}`
}

/** The terms' smallest principal, in base units: the loan the demo takes. */
function smallestPrincipal(): bigint {
  return unitsFromDecimal(termOf('Smallest principal'), PRINCIPAL.decimals)
}

/** The base units of a principal amount as the app writes it, such as `"1,100.50"`. */
function principalUnits(text: string): bigint {
  return unitsFromDecimal(text.replaceAll(',', ''), PRINCIPAL.decimals)
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Exactly `text`: a string `name` of a locator matches any label that contains it. */
function exactly(text: string): RegExp {
  return new RegExp(`^${escapeRegExp(text)}$`)
}

/** A cell's stacked lines (the loan book's figure over its companions), exactly. */
function stacked(...lines: string[]): RegExp {
  return new RegExp(`^${lines.map(escapeRegExp).join('\\s*')}$`)
}

/** A row of a details panel or a transaction's summary: its label, then its value. */
function detailRow(label: string, value: string): RegExp {
  return new RegExp(`${escapeRegExp(label)}\\s*${escapeRegExp(value)}`)
}

/** A typed decimal one base unit (of `decimals`) lower. */
function oneUnitBelow(text: string, decimals: number): string {
  return unitsToDecimal(unitsFromDecimal(text, decimals) - 1n, decimals)
}

/** The page scrolls only vertically. */
async function expectNoHorizontalScroll(page: Page, what: string): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth, `${what}: scrollWidth ≤ clientWidth`).toBeLessThanOrEqual(clientWidth)
}

/** The element lies within the viewport's width, so it is reachable without scrolling sideways. */
async function expectWithinWidth(page: Page, locator: Locator, what: string): Promise<void> {
  const box = await locator.boundingBox()
  const width = page.viewportSize()?.width ?? 0
  expect(box, `${what} is laid out`).not.toBeNull()
  expect(box!.x, `${what}: left edge`).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width, `${what}: right edge`).toBeLessThanOrEqual(width)
}

/** The page's table is no wider than its scroll area: every column shows without scrolling. */
async function expectTableFits(page: Page): Promise<void> {
  const { scrollWidth, clientWidth } = await page
    .getByRole('main')
    .locator('table')
    .first()
    .evaluate(table => ({
      scrollWidth: table.parentElement?.scrollWidth ?? 0,
      clientWidth: table.parentElement?.clientWidth ?? 0,
    }))
  expect(scrollWidth, 'the table: scrollWidth ≤ clientWidth').toBeLessThanOrEqual(clientWidth)
}

/**
 * Confirms the action in `scope` with its `label` button and waits for the broadcast; with
 * `confirmed`, also for the first confirmation. Checks the transaction's `summary` rows, then
 * closes it with "Done". `scope` is the open dialog (`page.getByRole('dialog')`), Review's
 * Accept panel (`getByRole('region', { name: 'Accept' })`), whose "Done" returns to Proposals, or
 * Repay's payment panel (`getByRole('region', { name: 'Your payment' })`), whose "Done" returns to
 * My loans: either way it is gone after.
 */
async function confirmTransaction(
  scope: Locator,
  label: string | RegExp,
  {
    confirmed = true,
    summary = [],
  }: { confirmed?: boolean; summary?: [label: string, value: string][] } = {},
): Promise<void> {
  const button = scope.getByRole('button', { name: label })
  await expect(button).toBeEnabled({ timeout: 2 * MINUTE })
  await button.click()
  const outcome = scope.getByText(
    confirmed ? /Transaction (complete|failed)/ : /Transaction (pending…|complete|failed)/,
  )
  await expect(outcome).toBeVisible({ timeout: CHAIN_TIMEOUT })
  if ((await outcome.textContent())?.includes('failed')) {
    throw new Error(`the transaction failed: ${await scope.innerText()}`)
  }
  for (const [name, value] of summary) await expect(scope).toContainText(detailRow(name, value))
  await scope.getByRole('button', { name: 'Done' }).click()
  await expect(scope).toBeHidden()
}

test('the lender console and the borrower app on Liquid testnet', async ({ browser }) => {
  fs.mkdirSync(OUTPUT, { recursive: true })
  const env = loadEnv()

  // The `wallets` stage exits 1 naming each shortfall, with the address to fund.
  const lendingKeys = lendingKeysOf(
    await test.step('the e2e wallets are funded', () => runE2e('wallets')),
  )

  const lenderContext = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const borrowerContext = await browser.newContext({ viewport: { width: 375, height: 812 } })
  const lender = await lenderContext.newPage()
  const borrower = await borrowerContext.newPage()
  const lenderNavigation = lender.getByRole('navigation', { name: 'Lender console' })
  const topBar = lender.getByRole('banner').filter({ has: lenderNavigation })
  const lenderNav = (name: string) => lenderNavigation.getByRole('link', { name })
  // At 375 px the borrower sees the phone bar: its one link is My loans, or New loan on My loans.
  const borrowerLink = (name: string) => borrower.getByRole('banner').getByRole('link', { name })
  let lenderKey = ''

  await test.step('1. the lender publishes its name and terms on /lend/profile', async () => {
    await lender.goto('/lend/profile')
    await connectSeedWallet(lender, env.lenderMnemonic)
    // The header names the key by its short form, and the signer on the wallet button.
    await expect(topBar.getByText(shortKeyText(lendingKeys.lender), { exact: true })).toBeVisible({
      timeout: 2 * MINUTE,
    })
    await expect(topBar.getByRole('button', { name: 'Seed phrase' })).toBeVisible()

    const publish = lender.getByRole('button', { name: 'Sign and publish' })
    await expect(publish).toBeVisible({ timeout: 2 * MINUTE })
    // The key signs the name with the terms: one form publishes both.
    const nameField = lender.getByRole('textbox', { name: 'Name in the directory', exact: true })
    await nameField.fill(LENDER_NAME)
    for (const [label, value] of TERMS) {
      await lender.getByRole('textbox', { name: label, exact: true }).fill(value)
    }
    await publish.click()
    await expect(lender.getByText('Profile published')).toBeVisible({ timeout: 2 * MINUTE })
    await expect(topBar.getByText(LENDER_NAME, { exact: true })).toBeVisible({
      timeout: 2 * MINUTE,
    })
    await shot(lender, 'lend-profile-published')

    // The profile shows the same key, short and whole.
    const main = lender.getByRole('main')
    await expect(main.getByText(shortKeyText(lendingKeys.lender), { exact: true })).toBeVisible()
    await expect(main.getByText(lendingKeys.lender, { exact: true })).toBeVisible()
    lenderKey = lendingKeys.lender

    // Opened again, the form starts from the published entry, verified against the key.
    await lenderNav('Proposals').click()
    await lenderNav('Profile').click()
    await expect(nameField).toHaveValue(LENDER_NAME, { timeout: MINUTE })
    await expect(main.getByText(/^Published /)).toBeVisible()
    for (const [label, value] of TERMS) {
      const field = lender.getByRole('textbox', { name: label, exact: true })
      await expect
        .poll(async () => Number(await field.inputValue()), { message: `${label} is pre-filled` })
        .toBe(Number(value))
    }
    await shot(lender, 'lend-profile-prefilled')

    // The top bar sits above the work area on a desktop, and still at 900 px, where it wraps.
    const main1280 = (await lender.getByRole('main').boundingBox())!
    const bar1280 = (await topBar.boundingBox())!
    expect(bar1280.y + bar1280.height).toBeLessThanOrEqual(main1280.y + 1)
    await lender.setViewportSize({ width: 900, height: 800 })
    await expect
      .poll(async () => {
        const bar = (await topBar.boundingBox())!
        const main = (await lender.getByRole('main').boundingBox())!
        return bar.y + bar.height <= main.y + 1
      })
      .toBe(true)
    await expectNoHorizontalScroll(lender, 'the lender console at 900 px')
    await shot(lender, 'lend-profile-900')
    await lender.setViewportSize({ width: 1280, height: 800 })
  })

  const loanRow = borrower
    .getByRole('main')
    .getByRole('listitem')
    .filter({
      hasText: `Waiting for ${LENDER_NAME}`,
    })
  let walletAddress = ''
  // The borrower's loan, once the lender accepted it: picked by the collateral its card's loan
  // line names, set below.
  let ownLoan: Locator = loanRow
  // That collateral, in base units: the least the lender takes for the principal, set below.
  let collateralUnits = 0n
  const send = borrower.getByRole('button', { name: 'Lock collateral and send' })

  await test.step('2. the borrower proposes within the terms, and not below them', async () => {
    await borrower.goto('/borrow')
    await connectSeedWallet(borrower, env.borrowerMnemonic)
    const walletButton = borrower.getByRole('banner').getByRole('button', { name: /\.\.\./ })
    await expect(walletButton).toBeVisible()
    walletAddress = (await walletButton.textContent()) ?? ''

    const lenderRow = borrower.getByRole('listitem').filter({ hasText: LENDER_NAME })
    await expect(lenderRow).toContainText(shortKeyText(lendingKeys.lender), { timeout: 2 * MINUTE })
    await shot(borrower, 'borrow-choose-lender')
    await lenderRow.getByRole('link', { name: `Borrow from ${LENDER_NAME}` }).click()
    await expect(borrower).toHaveURL(new RegExp(`/borrow/${lenderKey}\\?from=directory$`))

    // The form opens at the lender's minimums.
    const field = (name: string) => borrower.getByRole('textbox', { name, exact: true })
    await expect(field('You borrow')).toHaveValue(termOf('Smallest principal'))
    await expect(field('For')).toHaveValue(termOf('Shortest term'))
    await expect(field('At APR')).toHaveValue(termOf('Lowest APR'))
    const hint = borrower.getByText(/^At least \S+ \S+ for this amount$/)
    const least = /^At least (\S+) /.exec((await hint.textContent()) ?? '')?.[1] ?? ''
    await expect(field('You lock')).toHaveValue(least)
    collateralUnits = unitsFromDecimal(least, COLLATERAL.decimals)
    const leastText = collateralText(collateralUnits)
    ownLoan = borrower
      .getByRole('main')
      .getByRole('listitem')
      .filter({ hasText: `against ${leastText}` })

    // The summary follows the form as the borrower types: its first sentence says what they
    // repay by when, the next what happens to the collateral.
    const summary = borrower.getByRole('region', { name: 'Summary' })
    const sentence = summary.locator('p').first()
    await expect(summary).toContainText(`its share of your ${leastText}.`)
    await expect(summary).toContainText(
      `If you haven't repaid by then, ${LENDER_NAME} keeps what's left of it.`,
    )
    const atMinimums = (await sentence.textContent()) ?? ''
    expect(atMinimums).toMatch(new RegExp(`^You repay \\S+ ${PRINCIPAL.symbol} by `))
    await field('You borrow').fill('0.2')
    const doubled = 2n * collateralUnits
    await expect(field('You lock')).toHaveValue(unitsToDecimal(doubled, COLLATERAL.decimals))
    await expect(summary).toContainText(`its share of your ${collateralText(doubled)}.`)
    await expect(sentence).not.toHaveText(atMinimums)
    await field('You borrow').fill(termOf('Smallest principal'))
    await expect(sentence).toHaveText(atMinimums)

    // One basis point and one base unit below the minimums: each field says why.
    await field('At APR').fill(oneUnitBelow(termOf('Lowest APR'), PERCENT_DECIMALS))
    await field('You lock').fill(oneUnitBelow(least, COLLATERAL.decimals))
    await expect(borrower.getByText(/^The lender's lowest APR is /)).toBeVisible()
    await expect(
      borrower.getByText(`The lender needs at least ${leastText} for this principal.`),
    ).toBeVisible()
    await expect(sentence).toHaveText(/^Bring each field within the terms/)
    await expect(send).toBeDisabled()
    await shot(borrower, 'borrow-proposal-below')

    await field('At APR').fill(termOf('Lowest APR'))
    await field('You lock').fill(least)
    await expect(sentence).toHaveText(atMinimums)
    // Within the terms, sending still waits for the key the lender gave: pasted, it matches the
    // directory's.
    await expect(send).toBeDisabled()
    await borrower
      .getByRole('textbox', { name: `Paste the key ${LENDER_NAME} gave you` })
      .fill(lendingKeys.lender)
    await expect(borrower.getByText(`Matches ${LENDER_NAME}'s key in the directory.`)).toBeVisible()
    await expect(send).toBeEnabled({ timeout: 2 * MINUTE })
    await expectNoHorizontalScroll(borrower, 'the proposal page')
    await expectWithinWidth(borrower, sentence, 'the summary')
    await expectWithinWidth(borrower, send, '"Lock collateral and send"')
    await shot(borrower, 'borrow-proposal-minimums')

    // A private message to the lender, in the proposal's terms: the field counts its bytes.
    const messageField = borrower.getByRole('textbox', {
      name: `Private message to ${LENDER_NAME} (optional)`,
    })
    await messageField.fill(PROPOSAL_MESSAGE)
    await expect(
      borrower.getByText(`${messageBytes(PROPOSAL_MESSAGE)} / ${MESSAGE_LIMITS.creation} bytes`),
    ).toBeVisible()
    await expect(send).toBeEnabled()

    await send.click()
    await expect(borrower.getByRole('dialog', { name: 'Lock collateral and send' })).toBeVisible()
    await confirmTransaction(borrower.getByRole('dialog'), 'Lock collateral and send', {
      confirmed: false,
    })
    await expect(borrower).toHaveURL(/\/borrow\/loans$/)
    await expect(borrower.getByText('Your new proposal')).toBeVisible()

    await expect(loanRow).toBeVisible({ timeout: CHAIN_TIMEOUT })
    await expect(ownLoan).toContainText(`Waiting for ${LENDER_NAME}`)
    await expect(
      ownLoan.getByRole('button', { name: 'Cancel and take collateral back' }),
    ).toBeVisible()
    // The proposal received at an address past the shown one, which stays the user's: once the
    // wallet's scan sees the proposal, the button moves on past both.
    await expect(walletButton).not.toHaveText(walletAddress, { timeout: 5 * MINUTE })
    await shot(borrower, 'borrow-loans-waiting')
  })

  /** The row of the console's table on screen that holds `text`. */
  const tableRow = (text: string | RegExp) =>
    lender.getByRole('main').getByRole('row').filter({ hasText: text })
  /** The row of Proposals whose badge is exactly "Within": the proposal within the terms. */
  const withinRow = () =>
    lender
      .getByRole('main')
      .getByRole('row')
      .filter({ has: lender.getByText('Within', { exact: true }) })

  await test.step('3. a 15-block proposal shows as "term shorter than 1 day"', async () => {
    // An earlier demo's short proposal expired long ago: its confirmed record is removed here,
    // and the stage removes an unfinished one that expired, so the stage makes a new one.
    if (getRecord('short-proposal')?.status === 'confirmed') removeRecord('short-proposal')
    await runE2e('short-proposal')

    await lenderNav('Proposals').click()
    await expect(tableRow(/Term shorter than 1 day/i)).toBeVisible({ timeout: CHAIN_TIMEOUT })
    await expect(withinRow()).toBeVisible({ timeout: CHAIN_TIMEOUT })
    await shot(lender, 'lend-proposals-badge')
  })

  await test.step('5a. the lender accepts the short proposal outside its terms', async () => {
    // Its term is 15 blocks: it is accepted at once, and liquidated once the main loan is done.
    await tableRow(/Term shorter than 1 day/i)
      .getByRole('link', { name: 'Review' })
      .click()
    // Review: the proposal's own page, with its Accept panel.
    const review = lender.getByRole('main')
    const acceptPanel = review.getByRole('region', { name: 'Accept' })
    await expect(review).toContainText('This proposal is outside your terms:', {
      timeout: CHAIN_TIMEOUT,
    })
    await expect(review).toContainText('term shorter than 1 day')
    const accept = acceptPanel.getByRole('button', { name: 'Accept and lend' })
    await expect(accept).toBeDisabled()
    await review.getByText('Accept outside my terms').click()
    await expect(review.getByRole('checkbox', { name: 'Accept outside my terms' })).toBeChecked()
    await expect(accept).toBeEnabled()
    await shot(lender, 'lend-accept-outside-terms')
    await confirmTransaction(acceptPanel, 'Accept and lend')
  })

  /**
   * The loan book's filter "All". The book opens on Needs attention, which hides a loan once nothing
   * in it is urgent: a claimed installment, a claimed repayment, a liquidation.
   */
  const showAllLoans = async () => {
    const all = lender
      .getByRole('group', { name: 'Show loans' })
      .getByRole('button', { name: /^All\b/ })
    await expect(all).toBeVisible({ timeout: CHAIN_TIMEOUT })
    await all.click()
    await expect(all).toHaveAttribute('aria-pressed', 'true')
  }

  /** The loan book's cell of the column `name` in `row`. */
  const bookCell = async (row: Locator, name: string): Promise<Locator> => {
    const headers = await lender.getByRole('main').getByRole('columnheader').allTextContents()
    const index = headers.findIndex(header => header.trim() === name)
    if (index < 0) throw new Error(`the loan book has no column ${name}`)
    return row.getByRole('cell').nth(index)
  }

  const step4 =
    '4. the main loan: accepted, received, paid in two parts that release the collateral, and ' +
    'claimed in two'
  await test.step(step4, async () => {
    await withinRow().getByRole('link', { name: 'Review' }).click()
    const review = lender.getByRole('main')
    const acceptPanel = review.getByRole('region', { name: 'Accept' })
    await expect(review.getByText('Within all four', { exact: true })).toBeVisible({
      timeout: CHAIN_TIMEOUT,
    })
    await expect(review.getByText('Accept outside my terms')).toHaveCount(0)
    await shot(lender, 'lend-accept-within-terms')

    // The review shows the borrower's message, and the lender answers in the acceptance.
    const proposalMessage = review.getByRole('region', { name: 'Message from the borrower' })
    await expect(proposalMessage).toContainText(PROPOSAL_MESSAGE)
    await expect(proposalMessage).toContainText(MESSAGE_NOTE)
    await review.getByRole('textbox', { name: 'Private reply (optional)' }).fill(ACCEPTANCE_MESSAGE)
    await expect(
      review.getByText(`${messageBytes(ACCEPTANCE_MESSAGE)} / ${MESSAGE_LIMITS.signed} bytes`),
    ).toBeVisible()
    await shot(lender, 'lend-review-message')
    await confirmTransaction(acceptPanel, 'Accept and lend')

    // The borrower receives the principal.
    const receive = ownLoan.getByRole('button', { name: /^Receive / })
    await expect(ownLoan).toContainText('Ready to receive', { timeout: CHAIN_TIMEOUT })
    await expect(receive).toHaveText(`Receive ${principalText(smallestPrincipal())}`)
    await shot(borrower, 'borrow-loans-accepted')

    // My loans' timeline shows the borrower's message and the lender's answer, which the
    // borrower reads from the acceptance on chain.
    const messagesLink = ownLoan.getByRole('button', { name: 'Messages (2)', exact: true })
    await expect(messagesLink).toBeVisible({ timeout: CHAIN_TIMEOUT })
    await messagesLink.click()
    const timeline = borrower.getByRole('dialog')
    await expect(timeline).toContainText('Messages')
    const entries = timeline.getByRole('listitem')
    await expect(entries).toHaveCount(2)
    await expect(entries.nth(0)).toContainText('Proposal')
    await expect(entries.nth(0)).toContainText('(you)')
    await expect(entries.nth(0)).toContainText(PROPOSAL_MESSAGE)
    await expect(entries.nth(1)).toContainText('Acceptance')
    await expect(entries.nth(1)).toContainText(LENDER_NAME)
    await expect(entries.nth(1)).toContainText(ACCEPTANCE_MESSAGE)
    await expect(timeline.getByText('Unverified')).toHaveCount(0)
    await expect(timeline).toContainText(MESSAGE_NOTE)
    await shot(borrower, 'borrow-messages')
    await borrower.keyboard.press('Escape')
    await expect(timeline).toBeHidden()
    await receive.click()
    await confirmTransaction(
      borrower.getByRole('dialog'),
      `Receive ${principalText(smallestPrincipal())}`,
    )

    // Once the loan is read on chain, the card counts what is repaid of the repayment, its pill
    // says when it is due, and Repay names what it still owes: the whole repayment, before any
    // installment. It opens the loan's Repay page.
    const repay = ownLoan.getByRole('link', { name: /^Repay / })
    await expect(repay).toBeVisible({ timeout: CHAIN_TIMEOUT })
    const unread = new RegExp(`0 of \\S+ ${PRINCIPAL.symbol} repaid`)
    await expect(ownLoan).toContainText(unread, { timeout: 2 * MINUTE })
    await expect(ownLoan).toContainText(/Due in /)
    const owedText = /^Repay (\S+) /.exec((await repay.textContent()) ?? '')?.[1] ?? ''
    const repayment = principalUnits(owedText)
    const repaidOf = (paid: bigint) =>
      `${formatPrincipalUnits(paid, PRINCIPAL.decimals)} of ${principalText(repayment)} repaid`
    await expect(ownLoan).toContainText(repaidOf(0n))
    await shot(borrower, 'borrow-loans-active')

    // The borrower pays half of it as an installment. The form opens on what the loan owes, and
    // warns that the lender keeps an installment if it liquidates the loan. The installment
    // releases the collateral it pays for, by the release rule: `C − ceil((R − half)·C/R)`.
    const half = repayment / 2n
    const rest = repayment - half
    const release = releaseForPayment(
      { total: collateralUnits, repayment, owed: repayment, held: collateralUnits },
      half,
    )
    if (release === undefined || release <= 0n) {
      throw new Error(`half of the loan releases ${release} of ${collateralUnits} base units`)
    }
    const left = collateralUnits - release
    const payment = borrower.getByRole('region', { name: 'Your payment' })
    const soFar = borrower.getByRole('region', { name: 'This loan so far' })
    const amount = payment.getByRole('textbox', { name: 'You pay now', exact: true })
    const warning = payment.getByText(
      'Installments are not refunded if the loan is liquidated: the lender keeps them and the ' +
        'collateral.',
    )
    await repay.click()
    await expect(amount).toHaveValue(unitsToDecimal(repayment, PRINCIPAL.decimals), {
      timeout: 2 * MINUTE,
    })
    await expect(soFar).toContainText(detailRow('Paid so far', principalText(0n)))
    await expect(soFar).toContainText(detailRow('Still owed', principalText(repayment)))
    await expect(soFar).toContainText(detailRow('Collateral released', collateralText(0n)))
    await expect(soFar).toContainText(detailRow('Collateral left', collateralText(collateralUnits)))
    await amount.fill(unitsToDecimal(half, PRINCIPAL.decimals))
    await expect(warning).toBeVisible()
    await warning.scrollIntoViewIfNeeded()
    await shot(borrower, 'borrow-repay-installment')
    // "Done" returns to My loans.
    await confirmTransaction(payment, exactly(`Pay ${principalText(half)}`), {
      summary: [
        ['You pay', principalText(half)],
        ['Still owed after it', principalText(rest)],
        ['Collateral released', collateralText(release)],
        ['Collateral left after it', collateralText(left)],
      ],
    })
    // The card counts the installment once the indexer lists it, and shows the collateral it
    // released and what the loan still holds.
    await expect(ownLoan).toContainText(repaidOf(half), { timeout: CHAIN_TIMEOUT })
    await expect(repay).toHaveText(`Repay ${principalText(rest)}`, { timeout: CHAIN_TIMEOUT })
    await expect(ownLoan).toContainText(detailRow('Collateral released', collateralText(release)), {
      timeout: 2 * MINUTE,
    })
    await expect(ownLoan).toContainText(detailRow('Still locked', collateralText(left)))
    await shot(borrower, 'borrow-loans-installment')

    // The lender claims the installment: the loan book counts it as repaid and claimable.
    await lenderNav('Loan book').click()
    await showAllLoans()
    const lent = principalText(smallestPrincipal())
    const mainLoan = lender
      .getByRole('main')
      .getByRole('row')
      .filter({
        has: lender.getByRole('cell', { name: new RegExp(`^${escapeRegExp(lent)}\\s*repay `) }),
      })
    // The claim is named by what it takes, on the row and in its dialog (spec 5.6).
    const claimName = `Claim ${principalText(half)}`
    const claim = mainLoan.getByRole('button', { name: claimName, exact: true })
    await expect(claim).toBeVisible({ timeout: CHAIN_TIMEOUT })
    await expect(await bookCell(mainLoan, 'Repaid')).toHaveText(
      stacked(principalText(half), `owes ${formatPrincipalUnits(rest, PRINCIPAL.decimals)}`),
    )
    await expect(await bookCell(mainLoan, 'Claimable')).toHaveText(principalText(half))
    // The lender reads the installment, so it computes what the loan still holds, with what the
    // installment released under it.
    const collateralCell = await bookCell(mainLoan, 'Collateral')
    await expect(collateralCell).toHaveText(
      stacked(
        collateralText(left),
        `${formatCollateralUnits(release, COLLATERAL.decimals)} released`,
      ),
      { timeout: 2 * MINUTE },
    )
    // The row fits the console's width: nothing hides behind the table's sideways scroll.
    await expectTableFits(lender)
    await shot(lender, 'lend-loans-installment')
    await claim.click()
    await confirmTransaction(lender.getByRole('dialog'), exactly(claimName), {
      summary: [['You claim', principalText(half)]],
    })
    // Nothing is claimable once the indexer lists the installment as spent.
    await expect(await bookCell(mainLoan, 'Claimable')).toHaveText('–', { timeout: CHAIN_TIMEOUT })
    await expect(claim).toHaveCount(0)

    // The borrower repays the rest, which closes the loan, gives back the collateral the
    // installment left and burns the loan's carries.
    await repay.click()
    await expect(amount).toHaveValue(unitsToDecimal(rest, PRINCIPAL.decimals), {
      timeout: 2 * MINUTE,
    })
    await expect(soFar).toContainText(detailRow('Paid so far', principalText(half)))
    await expect(soFar).toContainText(detailRow('Still owed', principalText(rest)))
    await expect(soFar).toContainText(detailRow('Collateral released', collateralText(release)))
    await expect(soFar).toContainText(detailRow('Collateral left', collateralText(left)))
    await expect(warning).toBeVisible()
    await warning.scrollIntoViewIfNeeded()
    await shot(borrower, 'borrow-repay-rest')
    // The full repayment gives back what the installment left of the collateral.
    await confirmTransaction(payment, exactly(`Repay ${principalText(rest)}`), {
      summary: [
        ['You repay', principalText(rest)],
        ['Collateral back to you', collateralText(left)],
      ],
    })
    await expect(ownLoan).toContainText('Repaid', { timeout: CHAIN_TIMEOUT })
    // The card closes in one line: the repayment in full, and the collateral the borrower locked.
    await expect(ownLoan).toContainText(
      `repaid in full. Your ${collateralText(collateralUnits)} came back to you.`,
      { timeout: CHAIN_TIMEOUT },
    )

    // The lender's final claim takes the repayment of the rest: no installment is left to sweep.
    // It is named by what it pays, the repayment less the installment claimed, and its dialog
    // says so before it is signed.
    await expect(await bookCell(mainLoan, 'Claimable')).toHaveText(principalText(rest), {
      timeout: CHAIN_TIMEOUT,
    })
    const finalClaimName = `Claim ${principalText(rest)}`
    const claimRepayment = mainLoan.getByRole('button', { name: finalClaimName, exact: true })
    await expect(claimRepayment).toBeVisible()
    await claimRepayment.click()
    const finalClaimDialog = lender.getByRole('dialog')
    await expect(finalClaimDialog).toContainText(detailRow('You claim now', principalText(rest)))
    await confirmTransaction(finalClaimDialog, exactly(finalClaimName), {
      summary: [['You claim now', principalText(rest)]],
    })
    // The book shows the loan repaid in full, with nothing left to claim.
    await expect(mainLoan).toContainText('Claimed', { timeout: CHAIN_TIMEOUT })
    await expect(await bookCell(mainLoan, 'Repaid')).toHaveText(
      stacked(principalText(repayment), 'repaid in full'),
      { timeout: 2 * MINUTE },
    )
    await expect(await bookCell(mainLoan, 'Claimable')).toHaveText('–')
    await expect(claimRepayment).toHaveCount(0)
    await shot(lender, 'lend-loans-claimed')
  })

  await test.step('5b. the lender liquidates the short loan once it expired', async () => {
    // Liquidated, the loan leaves Needs attention.
    await showAllLoans()
    const liquidate = lender.getByRole('main').getByRole('button', { name: 'Liquidate' })
    await expect(liquidate).toBeVisible({ timeout: 3 * CHAIN_TIMEOUT })
    await expect(tableRow('Overdue')).toBeVisible()
    await liquidate.click()
    await confirmTransaction(lender.getByRole('dialog'), 'Liquidate')
    await expect(tableRow('Liquidated')).toBeVisible({ timeout: CHAIN_TIMEOUT })
    await shot(lender, 'lend-loans-liquidated')

    const shortLoan = borrower
      .getByRole('main')
      .getByRole('listitem')
      .filter({ hasText: `against ${SHORT_COLLATERAL}` })
    await expect(shortLoan).toContainText('Collateral taken', { timeout: CHAIN_TIMEOUT })
  })

  await test.step('6. every page at 375 px, and a screenshot of each', async () => {
    await borrowerLink('New loan').click()
    await expect(borrower.getByRole('link', { name: `Borrow from ${LENDER_NAME}` })).toBeVisible()
    await expectNoHorizontalScroll(borrower, 'Choose a lender')
    await shot(borrower, 'borrow-choose')
    await borrower.getByRole('link', { name: `Borrow from ${LENDER_NAME}` }).click()
    await expect(send).toBeVisible()
    await expectNoHorizontalScroll(borrower, 'the proposal page')
    await shot(borrower, 'borrow-proposal')
    await borrowerLink('My loans').click()
    await expect(ownLoan).toBeVisible({ timeout: 2 * MINUTE })
    await expectNoHorizontalScroll(borrower, 'My loans')
    await shot(borrower, 'borrow-loans')

    for (const [tab, heading, file] of [
      ['Proposals', /proposals? waits? for you/i, 'lend-proposals'],
      ['Loan book', 'Loan book', 'lend-loans'],
      ['Profile', 'Profile and terms', 'lend-profile'],
    ] as const) {
      await lenderNav(tab).click()
      await expect(lender.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await shot(lender, file)
    }
  })

  await lenderContext.close()
  await borrowerContext.close()
})
