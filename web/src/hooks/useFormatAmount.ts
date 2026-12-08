import { useMemo } from 'react'

import { NETWORK_CONFIG } from '@/constants/network-config'
import { useAssetDenomination } from '@/providers/assetDenomination/useAssetDenomination'
import { formatPrincipalUnits } from '@/utils/format'
import {
  formatPolicyAssetAmount,
  formatPolicyAssetDisplay,
  getPolicyAssetUnit,
} from '@/utils/policyAssetDenomination'

/** The app's amount writers, in the Balance unit the wallet menu chose: the same until it changes. */
export function useFormatAmount() {
  const { denomination } = useAssetDenomination()

  return useMemo(() => {
    const { collateralAsset, principalAsset } = NETWORK_CONFIG
    return {
      denomination,
      collateralUnit: getPolicyAssetUnit(denomination, collateralAsset),
      formatCollateralAmount: (amount: bigint) =>
        formatPolicyAssetAmount(amount, denomination, collateralAsset),
      formatCollateralDisplay: (amount: bigint) =>
        formatPolicyAssetDisplay(amount, denomination, collateralAsset),
      formatPrincipalAmount: (amount: bigint) =>
        `${formatPrincipalUnits(amount, principalAsset.decimals)} ${principalAsset.symbol}`,
    }
  }, [denomination])
}
