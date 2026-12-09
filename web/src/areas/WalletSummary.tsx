import type { ReactNode } from 'react'

import { WalletButton } from '@/components/WalletButton'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { useFormatAmount } from '@/hooks/useFormatAmount'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'
import { useWallet } from '@/providers/wallet/useWallet'

import { shownBalance } from './walletBalance'

/**
 * A top bar's wallet block, left-ruled from 640 px: the principal balance over the collateral
 * balance, with "Confirming" under them while `confirming`, then `children`, the wallet's button.
 * The third line is no wider than a balance and keeps the block as tall as the wide bars' tabs.
 * The fixtures (`/dev/lend/…`, `/dev/borrow/…`) fill it with fixed text.
 */
export function WalletFigures({
  principal,
  collateral,
  confirming = false,
  children,
}: {
  principal: string
  collateral: string
  confirming?: boolean
  children: ReactNode
}) {
  return (
    <div className='border-line flex min-w-0 items-center justify-between gap-3 sm:border-s sm:ps-4'>
      <section aria-label='Wallet balance' className='flex min-w-0 flex-col'>
        <span className='text-sm font-semibold whitespace-nowrap tabular-nums'>{principal}</span>
        <span className='text-muted text-xs whitespace-nowrap tabular-nums'>{collateral}</span>
        {confirming && (
          <span className='text-muted flex items-center gap-1 text-xs whitespace-nowrap'>
            <span
              aria-hidden='true'
              className='bg-private-ink size-1.5 shrink-0 rounded-full motion-safe:animate-pulse'
            />
            Confirming
          </span>
        )}
      </section>
      {children}
    </div>
  )
}

/**
 * The connected wallet in a top bar: its balance of the pair's two assets (`shownBalance`: the
 * confirmed coins, which the flows spend, and what the app's own transactions pay the wallet before
 * a block confirms them), "Confirming" while one of them waits, and the wallet button, which names
 * the signer, or with `showSigner` false shows the receive address (the borrower's phone bar).
 * Nothing before the wallet is ready: the page below asks to connect.
 */
export default function WalletSummary({ showSigner = true }: { showSigner?: boolean }) {
  const { isReady, confirmedBalances, unconfirmedCoins } = useWallet()
  const { privateTxs } = usePendingTransactions()
  const { formatCollateralDisplay, formatPrincipalAmount } = useFormatAmount()
  const { collateralAsset, principalAsset } = NETWORK_CONFIG

  // The wallet loads its balances before it is ready, so a missing asset holds nothing.
  if (!isReady) return null

  const { amounts, confirming } = shownBalance(confirmedBalances, unconfirmedCoins, privateTxs)
  return (
    <WalletFigures
      principal={formatPrincipalAmount(amounts[principalAsset.id] ?? 0n)}
      collateral={formatCollateralDisplay(amounts[collateralAsset.id] ?? 0n)}
      confirming={confirming}
    >
      <WalletButton showSigner={showSigner} />
    </WalletFigures>
  )
}
