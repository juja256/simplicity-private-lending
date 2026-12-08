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

/** Whole sats, ungrouped or grouped in thousands with commas: `"8500000"`, `"8,500,000"`. */
const WHOLE_SATS = /^(\d+|\d{1,3}(,\d{3})+)$/

/**
 * A collateral field in `denomination`: in L-BTC, whole coins as the terms parse them
 * (`unitsFromDecimal`), written without grouping (`"0.085"`); in sats, whole sats, grouped or not,
 * written grouped (`"8,500,000"`), with `satsUnit` beside them.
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
  return {
    denomination,
    unit: satsUnit,
    inputMode: 'numeric',
    parse: text => {
      const trimmed = text.trim()
      if (!WHOLE_SATS.test(trimmed)) {
        throw new RangeError(`Enter a whole number of ${satsUnit}, such as 8,500,000.`)
      }
      const units = BigInt(trimmed.replaceAll(',', ''))
      if (units > U64_MAX) throw new RangeError('The amount is too large.')
      return units
    },
    text: units => formatCollateralUnits(units, 0),
  }
}
