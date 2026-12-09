import { useId } from 'react'

import { UiButton } from '@/components/ui/UiButton'
import { NETWORK_CONFIG } from '@/constants/network-config'
import { usePolicyAssetUtxos } from '@/hooks/usePolicyAssetUtxos'
import { type SplitOffer, splitOffer } from '@/privateLending/splitCoins'
import { usePendingTransactions } from '@/providers/pendingTransactions/usePendingTransactions'

/** Why "Split coins" waits, under it. */
const WAIT_REASON: Record<Extract<SplitOffer, { kind: 'wait' }>['reason'], string> = {
  split: 'Splitting your coins. They count once confirmed, in about a minute.',
  proposal: 'A proposal you signed was not sent. Send it again or discard it in My loans first.',
}

interface WalletCoinsRowProps {
  /** The wallet's confirmed coins of the policy asset, or null while they load. */
  coins: number | null
  /** What "Split coins" opens (`splitOffer`), or null until the saved transactions load. */
  offer: SplitOffer | null
  onSplit: () => void
}

/**
 * The wallet menu's "Coins", under "Balance unit": how many confirmed coins of the policy asset
 * the wallet holds, and "Split coins", enabled while it opens something (`splitOffer`), with why
 * it waits otherwise. Stacked, as the menu is narrow on a phone. The dev page (`/dev/components`)
 * shows it on fixed data, since the menu needs a connected wallet.
 */
export function WalletCoinsRow({ coins, offer, onSplit }: WalletCoinsRowProps) {
  const reasonId = useId()
  const { symbol } = NETWORK_CONFIG.collateralAsset
  const reason = offer?.kind === 'wait' ? WAIT_REASON[offer.reason] : null

  return (
    <div className='flex flex-col gap-1.5'>
      <span className='text-muted text-[11px] font-semibold tracking-wide'>Coins</span>
      <p className='text-sm'>
        {coins === null ? (
          <span className='text-muted'>Loading your coins…</span>
        ) : (
          <>
            <span className='font-semibold tabular-nums'>{coins}</span> confirmed{' '}
            <span className='whitespace-nowrap'>{symbol}</span> {coins === 1 ? 'coin' : 'coins'}
          </>
        )}
      </p>
      <UiButton
        variant='secondary'
        fullWidth
        className='rounded-lg'
        isDisabled={coins === null || offer === null || offer.kind === 'wait'}
        aria-describedby={reason ? reasonId : undefined}
        onPress={onSplit}
      >
        Split coins
      </UiButton>
      {reason && (
        // As wide as the menu, without widening it: the sentence wraps instead.
        <p id={reasonId} className='text-muted w-0 min-w-full text-xs'>
          {reason}
        </p>
      )}
    </div>
  )
}

/** `WalletCoinsRow` on the connected wallet's coins and saved transactions. */
export default function WalletCoins({ onSplit }: { onSplit: () => void }) {
  const { utxos, isLoading } = usePolicyAssetUtxos(true)
  const { privateTxs, privateTxsLoaded } = usePendingTransactions()
  return (
    <WalletCoinsRow
      coins={isLoading ? null : utxos.length}
      offer={privateTxsLoaded ? splitOffer(privateTxs) : null}
      onSplit={onSplit}
    />
  )
}
