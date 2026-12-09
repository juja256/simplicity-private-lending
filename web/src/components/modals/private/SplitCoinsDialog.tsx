import { useState } from 'react'

import { type AmountFormat, useAmountFormat } from '@/areas/amountFormat'
import DetailsPanel, { type DetailRow } from '@/components/DetailsPanel'
import ArrowSquareOutIcon from '@/components/icons/ArrowSquareOutIcon'
import Notice from '@/components/Notice'
import PrivacyTag from '@/components/PrivacyTag'
import { env } from '@/constants/env'
import { ExternalLink } from '@/constants/links'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { usePolicyAssetUtxos } from '@/hooks/usePolicyAssetUtxos'
import { buildSplitCoins } from '@/privateLending/flows/splitCoins'
import { usePrivateFeeRate, usePrivateFlowDeps } from '@/privateLending/hooks/usePrivateFlowDeps'
import { usePrivateTransaction } from '@/privateLending/hooks/usePrivateTransaction'
import { syncInSession } from '@/privateLending/lendingKeyHolder'
import {
  planSplit,
  type SplitPlan,
  type SplitPlanOk,
  splitSummaryRows,
  unsentSplit,
} from '@/privateLending/splitCoins'
import type { PrivateTxRecord } from '@/providers/pendingTransactions/types'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'
import { useWallet } from '@/providers/wallet/useWallet'
import { truncateAddress } from '@/utils/format'

import PrivateTxShell from './PrivateTxShell'

/** The split the dialog shows: the plan over the wallet's confirmed coins, and how many they are. */
export interface SplitShownPlan {
  plan: SplitPlan<unknown>
  coinsNow: number
}

export interface SplitCoinsViewProps {
  isOpen: boolean
  onClose: () => void
  /** The split as the wallet's coins and the fee rate make it now, or null while they load. */
  live: SplitShownPlan | null
  /** A split saved by an earlier attempt that no broadcast accepted: the dialog offers it again. */
  unsentTx?: PrivateTxRecord
  /** Builds, signs, saves and broadcasts the split `plan` shows, within its bounds. */
  execute: (plan: SplitPlanOk<unknown>) => Promise<{ txid: string }>
  fmt: AmountFormat
}

const { symbol } = NETWORK_CONFIG.collateralAsset

/** "Get test assets", on testnet, as the site's footer links it. */
function TestAssetsLink() {
  if (env.VITE_NETWORK !== 'liquidtestnet') return null
  return (
    <a
      className='focus-visible:outline-focus inline-flex min-h-11 items-center gap-1 self-start rounded-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2'
      href={ExternalLink.Faucet}
      target='_blank'
      rel='noopener noreferrer'
    >
      Get test assets
      <ArrowSquareOutIcon className='size-3' />
    </a>
  )
}

/** Why there is no split to make, or that the coins and the fee rate are loading. */
function NoSplit({ shown, fmt }: { shown: SplitShownPlan | null; fmt: AmountFormat }) {
  if (shown === null || (!shown.plan.ok && shown.plan.reason === 'no-fee-rate')) {
    return (
      <p role='status' className='text-muted text-sm'>
        {shown === null ? 'Loading your coins…' : 'Loading the fee rate…'}
      </p>
    )
  }
  if (shown.plan.ok) return null
  const asset = <span className='whitespace-nowrap'>{symbol}</span>
  return (
    <Notice className='flex flex-col gap-1'>
      <p>
        {shown.plan.reason === 'no-coins' ? (
          <>Your wallet has no confirmed {asset} to split.</>
        ) : (
          <>
            Too little {asset} to split: it needs{' '}
            <span className='whitespace-nowrap'>{fmt.collateral(shown.plan.needSats ?? 0n)}</span>{' '}
            more.
          </>
        )}
      </p>
      <TestAssetsLink />
    </Notice>
  )
}

/**
 * The "Split coins" dialog on its data: the split's coins now and after and its fee, as the plan
 * bounds them, or why there is none to make, and what stays private. The split confirmed is kept:
 * its rows and bounds stay while it runs and once it is sent, whatever the wallet's coins do
 * meanwhile. On a saved split that no broadcast accepted, the dialog offers it again, or to
 * discard it, never a second split. The dev page (`/dev/components`) shows it on fixed data.
 */
export function SplitCoinsView({
  isOpen,
  onClose,
  live,
  unsentTx,
  execute,
  fmt,
}: SplitCoinsViewProps) {
  const [confirmed, setConfirmed] = useState<SplitShownPlan | null>(null)
  const shown = confirmed ?? live
  const plan = shown?.plan

  const rows: DetailRow[] = unsentTx
    ? [
        {
          label: 'Split transaction',
          value: truncateAddress(unsentTx.txid),
          copyValue: unsentTx.txid,
        },
      ]
    : shown !== null && shown.plan.ok
      ? splitSummaryRows(shown.plan, shown.coinsNow, fmt)
      : []

  const run = () => {
    if (shown === null || !shown.plan.ok) {
      return Promise.reject(new Error('There is no split to make.'))
    }
    setConfirmed(shown)
    return execute(shown.plan)
  }

  return (
    <PrivateTxShell
      isOpen={isOpen}
      title='Split coins'
      chip={null}
      label='Split coins'
      eyebrow='Split coins'
      summary={rows}
      unsentTx={unsentTx}
      execute={run}
      canConfirm={unsentTx !== undefined || plan?.ok === true}
      onClose={onClose}
      doneNote='Coins split. They count once confirmed, in about a minute.'
    >
      {rows.length > 0 ? <DetailsPanel rows={rows} /> : <NoSplit shown={shown} fmt={fmt} />}
      <p className='text-ink-body text-sm'>Everything stays in your wallet except the fee.</p>
      <p className='text-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm'>
        <PrivacyTag kind='public' />
        <span>A transaction from your wallet to itself. Not the amounts.</span>
      </p>
    </PrivateTxShell>
  )
}

/**
 * "Split coins": one transaction from the wallet to itself that gives it the coins a proposal
 * spends (`buildSplitCoins`), from Propose's coin notice and the wallet menu (`splitOffer`). Only
 * for wallets that can run private loans. Mount it afresh for each opening: it reads the saved
 * split once, as it mounts. The wallet is synced before the build, and the build refuses a split
 * above the fee, or below the last coin, that the dialog showed.
 */
export default function SplitCoinsDialog({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) {
  const { privateCapable, syncWallet, getLendingKey } = useWallet()
  const { privateTxs } = usePendingTransactions()
  const { utxos: coins, isLoading: coinsLoading } = usePolicyAssetUtxos(isOpen && privateCapable)
  const feeRate = usePrivateFeeRate(isOpen && privateCapable)
  const fmt = useAmountFormat()
  const getDeps = usePrivateFlowDeps()
  const { run } = usePrivateTransaction()
  const [unsentTx] = useState(() => unsentSplit(privateTxs))

  if (!privateCapable) return null

  const live: SplitShownPlan | null = coinsLoading
    ? null
    : { plan: planSplit(coins, coin => coin.value, feeRate), coinsNow: coins.length }

  const execute = (plan: SplitPlanOk<unknown>) =>
    run({ kind: 'private_split_coins' }, async () => {
      // The session's key only marks the session: the build stops if the wallet changed.
      await syncInSession(getLendingKey, syncWallet)
      return buildSplitCoins(await getDeps(), plan)
    })

  return (
    <SplitCoinsView
      isOpen={isOpen}
      onClose={onClose}
      live={live}
      unsentTx={unsentTx}
      execute={execute}
      fmt={fmt}
    />
  )
}
