import { useMemo } from 'react'

import { NETWORK_CONFIG } from '@/constants/network-config'
import { useFormatAmount } from '@/hooks/useFormatAmount'
import { useAssetDenomination } from '@/providers/assetDenomination/useAssetDenomination'

import { type CollateralInput, collateralInput } from './collateralInput'

/** How the two areas write amounts, so their pure rules can take it as an argument. */
export interface AmountFormat {
  /** Principal base units with the principal's symbol, such as `"5,000 USDt"`. */
  principal(units: bigint): string
  /** Collateral base units in the chosen denomination, with its unit, such as `"0.085 L-BTC"`. */
  collateral(units: bigint): string
}

/**
 * The app's `AmountFormat`: `useFormatAmount`'s principal amount and collateral display. The same
 * object until the Balance unit changes, so a memo can depend on it.
 */
export function useAmountFormat(): AmountFormat {
  const { formatPrincipalAmount, formatCollateralDisplay } = useFormatAmount()
  return useMemo(
    () => ({ principal: formatPrincipalAmount, collateral: formatCollateralDisplay }),
    [formatPrincipalAmount, formatCollateralDisplay],
  )
}

/**
 * The app's field for a collateral amount (`collateralInput`), in the Balance unit the wallet menu
 * chose: the configured collateral asset in whole coins, or its sats.
 */
export function useCollateralInput(): CollateralInput {
  const { denomination } = useAssetDenomination()
  return useMemo(
    () =>
      collateralInput(
        denomination,
        NETWORK_CONFIG.collateralAsset,
        NETWORK_CONFIG.policyAssetSatsUnit,
      ),
    [denomination],
  )
}
