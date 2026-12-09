import { ToastProvider } from '@heroui/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { PropsWithChildren } from 'react'

import { AssetDenominationProvider } from './assetDenomination/AssetDenominationProvider'
import { ChainTipWatcher } from './chainTip/ChainTipWatcher'
import { IndexerSubscription } from './indexerEvents/IndexerSubscription'
import { LwkProvider } from './lwk/LwkProvider'
import { PendingTransactionsProvider } from './pendingTransactions/PendingTransactionsProvider'
import { queryClient } from './queryClient'
import { TxProgressProvider } from './txProgress/TxProgressProvider'
import { RescanOnBlock } from './wallet/RescanOnBlock'
import { WalletProvider } from './wallet/WalletProvider'

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <LwkProvider>
        <WalletProvider>
          <ChainTipWatcher />
          <IndexerSubscription>
            <TxProgressProvider>
              <AssetDenominationProvider>
                <PendingTransactionsProvider>
                  <RescanOnBlock />
                  {children}
                </PendingTransactionsProvider>
              </AssetDenominationProvider>
              <ToastProvider placement='top end' />
            </TxProgressProvider>
          </IndexerSubscription>
        </WalletProvider>
      </LwkProvider>
    </QueryClientProvider>
  )
}
