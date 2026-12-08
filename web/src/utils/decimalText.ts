// Decimal text grouped for reading, with no imports, so pure modules such as `lenderTerms.ts` (which
// Node scripts import) can use it. `format.ts` re-exports its amount writers for the app.
//
// One rule writes every amount someone pays, receives or locks, and never rounds it: a principal
// amount whole without decimals, any other with two at least ("5,000", "12,795.90",
// "5,086.30136987"); a collateral amount with its trailing zeros dropped ("0.085"), or in sats
// whole and grouped ("8,500,000").
export const GROUP_LOCALE = 'en-US'

/** A whole part grouped in thousands, and a fraction with its trailing zeros dropped. */
export function formatDecimalParts(whole: bigint, frac: string, negative = false): string {
  const wholeStr = whole.toLocaleString(GROUP_LOCALE)
  const fracStr = frac.replace(/0+$/, '')
  const out = fracStr ? `${wholeStr}.${fracStr}` : wholeStr
  return negative ? `-${out}` : out
}

/**
 * Base units as whole coins, exactly, grouped, with a fraction of at least `minFraction` decimals
 * (and never more than the asset has) when the amount is not whole; a negative one with its sign.
 */
function unitsText(units: bigint, decimals: number, minFraction: number): string {
  const negative = units < 0n
  const abs = negative ? -units : units
  const base = 10n ** BigInt(decimals)
  const fraction = (abs % base).toString().padStart(decimals, '0').replace(/0+$/, '')
  const padded = fraction === '' ? '' : fraction.padEnd(Math.min(minFraction, decimals), '0')
  const whole = (abs / base).toLocaleString(GROUP_LOCALE)
  const text = padded === '' ? whole : `${whole}.${padded}`
  return negative ? `-${text}` : text
}

/**
 * Principal base units as whole coins, exactly: a whole amount without decimals, any other with
 * two at least, as many as it needs: `"5,000"`, `"12,795.90"`, `"5,086.30136987"`.
 */
export function formatPrincipalUnits(units: bigint, decimals: number): string {
  return unitsText(units, decimals, 2)
}

/**
 * Collateral base units as whole coins, exactly, trailing zeros dropped: `"0.085"`,
 * `"0.22587053"`. In sats, with `decimals` 0, whole sats grouped: `"8,500,000"`.
 */
export function formatCollateralUnits(units: bigint, decimals: number): string {
  return unitsText(units, decimals, 0)
}

/**
 * A rate of principal coins per whole collateral coin, the exact fraction `numerator /
 * denominator`, for reading: a whole rate without decimals, any other with two, rounded up, so
 * that a rate never reads lower (safer for the lender) than it is, nor exact when it is not. Not
 * an amount anyone pays, so it may round.
 */
function rateText(numerator: bigint, denominator: bigint): string {
  if (numerator % denominator === 0n) return (numerator / denominator).toLocaleString(GROUP_LOCALE)
  const cents = (numerator * 100n + denominator - 1n) / denominator
  const decimals = (cents % 100n).toString().padStart(2, '0')
  return `${(cents / 100n).toLocaleString(GROUP_LOCALE)}.${decimals}`
}

/**
 * The principal per whole collateral coin, as `maxPrincipalPerCollateralToDisplay` writes a
 * lender's rate exactly, for reading (`rateText`): `"58823.52941176"` → `"58,823.53"`,
 * `"6200.5"` → `"6,200.50"`, `"62000"` → `"62,000"`.
 */
export function formatPerCollateralRate(exact: string): string {
  const [whole, fraction = ''] = exact.split('.')
  return rateText(BigInt(whole + fraction), 10n ** BigInt(fraction.length))
}

/**
 * The principal per whole collateral coin of a proposal's amounts (base units), counted exactly
 * from them for reading (`rateText`), never from a rate already rounded to base units: 1,000 TEST
 * against 0.16666666 tL-BTC is 6,000.00024, `"6,000.01"`. Collateral above 0.
 */
export function formatPrincipalPerCollateral(
  principal: bigint,
  collateral: bigint,
  principalDecimals: number,
  collateralDecimals: number,
): string {
  if (collateral <= 0n) throw new RangeError('The collateral must be above 0.')
  return rateText(
    principal * 10n ** BigInt(collateralDecimals),
    collateral * 10n ** BigInt(principalDecimals),
  )
}
