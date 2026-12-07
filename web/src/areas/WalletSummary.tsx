import type { ReactNode } from 'react'

import { WalletButton } from '@/components/WalletButton'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { useFormatAmount } from '@/hooks/useFormatAmount'
import { useWallet } from '@/providers/wallet/useWallet'

/**
 * A top bar's wallet block, left-ruled from 640 px: the principal balance over the collateral
 * balance, then `children`, the wallet's button. The fixtures (`/dev/lend/…`, `/dev/borrow/…`)
 * fill it with fixed text.
 */
export function WalletFigures({
  principal,
  collateral,
  children,
}: {
  principal: string
  collateral: string
  children: ReactNode
}) {
  return (
    <div className='border-line flex min-w-0 items-center justify-between gap-3 sm:border-s sm:ps-4'>
      <section aria-label='Wallet balance' className='flex min-w-0 flex-col'>
        <span className='text-sm font-semibold whitespace-nowrap tabular-nums'>{principal}</span>
        <span className='text-muted text-xs whitespace-nowrap tabular-nums'>{collateral}</span>
      </section>
      {children}
    </div>
  )
}

/**
 * The connected wallet in a top bar: its confirmed balance of the pair's two assets, which the
 * flows spend, and the wallet button, which names the signer, or with `showSigner` false shows the
 * receive address (the borrower's phone bar). Nothing before the wallet is ready: the page below
 * asks to connect.
 */
export default function WalletSummary({ showSigner = true }: { showSigner?: boolean }) {
  const { isReady, confirmedBalances } = useWallet()
  const { formatCollateralDisplay, formatPrincipalAmount } = useFormatAmount()
  const { collateralAsset, principalAsset } = NETWORK_CONFIG

  // The wallet loads its balances before it is ready, so a missing asset holds nothing.
  if (!isReady) return null

  return (
    <WalletFigures
      principal={formatPrincipalAmount(BigInt(confirmedBalances[principalAsset.id] ?? 0))}
      collateral={formatCollateralDisplay(BigInt(confirmedBalances[collateralAsset.id] ?? 0))}
    >
      <WalletButton showSigner={showSigner} />
    </WalletFigures>
  )
}
