import { useFormatAmount } from '@/hooks/useFormatAmount'

/** How the two areas write amounts, so their pure rules can take it as an argument. */
export interface AmountFormat {
  /** Principal base units with the principal's symbol, such as `"5,000 USDt"`. */
  principal(units: bigint): string
  /** Collateral base units in the chosen denomination, with its unit, such as `"0.085 L-BTC"`. */
  collateral(units: bigint): string
}

/** The app's `AmountFormat`: `useFormatAmount`'s principal amount and collateral display. */
export function useAmountFormat(): AmountFormat {
  const { formatPrincipalAmount, formatCollateralDisplay } = useFormatAmount()
  return { principal: formatPrincipalAmount, collateral: formatCollateralDisplay }
}
