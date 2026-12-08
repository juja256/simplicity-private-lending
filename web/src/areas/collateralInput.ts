// A field that takes a collateral amount (Propose's "You lock"), in the Balance unit the wallet
// menu chose: whole coins (L-BTC), or whole sats, read and written exactly, so that the field
// reads back what it wrote. This module is pure (no React, no `import.meta.env`), so tests and the
// borrower's rules import it; `useCollateralInput` builds it for the app.
import type { PairAsset } from '@/constants/resolve-network-config'
import { U64_MAX, unitsFromDecimal, unitsToDecimal } from '@/privateLending/lenderTerms'
import type { PolicyAssetDenomination } from '@/providers/assetDenomination/constants'
import { formatCollateralUnits } from '@/utils/decimalText'

/** How a field takes a collateral amount, in the unit the wallet menu chose. */
export interface CollateralInput {
  denomination: PolicyAssetDenomination
  /** The unit beside the field: the asset's symbol, or its sats (`"tLsats"`). */
  unit: string
  /** The keyboard the field asks for: whole sats take digits alone. */
  inputMode: 'decimal' | 'numeric'
  /**
   * Base units of the text typed in `unit`. Throws a `RangeError` with the field's message for a
   * text that is not such an amount, empty included, and for one above `u64::MAX`.
   */
  parse(text: string): bigint
  /** The text of base units in `unit`, as the field shows it: `parse` reads it back exactly. */
  text(units: bigint): string
}

/**
 * Whole sats, ungrouped or grouped in thousands with commas: `"8500000"`, `"8,500,000"`, and `"0"`.
 * No leading zero, grouped or not: `"0,085"` is 0.085 to one who writes decimals with a comma, and
 * `"0085"` most likely a decimal with its separator lost.
 */
const WHOLE_SATS = /^(0|[1-9]\d*|[1-9]\d{0,2}(,\d{3})+)$/

/**
 * A collateral field in `denomination`: in L-BTC, whole coins as the terms parse them
 * (`unitsFromDecimal`), written without grouping (`"0.085"`); in sats, whole sats, grouped or not,
 * with `satsUnit` beside them, written as digits alone (`"8500000"`), so that adding or deleting
 * a digit of the text the field wrote still reads. Everywhere else writes sats grouped.
 */
export function collateralInput(
  denomination: PolicyAssetDenomination,
  asset: Pick<PairAsset, 'decimals' | 'symbol'>,
  satsUnit: string,
): CollateralInput {
  if (denomination === 'lbtc') {
    return {
      denomination,
      unit: asset.symbol,
      inputMode: 'decimal',
      parse: text => unitsFromDecimal(text, asset.decimals),
      text: units => unitsToDecimal(units, asset.decimals),
    }
  }
  // One who typed a decimal, with a point or a comma, learns how many sats make a coin.
  const coin = formatCollateralUnits(10n ** BigInt(asset.decimals), 0)
  const wholeSats = `Enter a whole number of ${satsUnit}, with no decimals: 1 ${asset.symbol} is ${coin} ${satsUnit}.`
  return {
    denomination,
    unit: satsUnit,
    inputMode: 'numeric',
    parse: text => {
      const trimmed = text.trim()
      if (!WHOLE_SATS.test(trimmed)) throw new RangeError(wholeSats)
      const units = BigInt(trimmed.replaceAll(',', ''))
      if (units > U64_MAX) throw new RangeError('The amount is too large.')
      return units
    },
    text: units => units.toString(),
  }
}
