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
 * The principal per whole collateral coin, as `maxPrincipalPerCollateralToDisplay` writes it
 * exactly, for reading: a whole rate without decimals, any other with two, rounded up, so that a
 * rate never reads lower (safer for the lender) than it is: `"58823.52941176"` → `"58,823.53"`,
 * `"6200.5"` → `"6,200.50"`, `"62000"` → `"62,000"`. Not an amount anyone pays, so it may round.
 */
export function formatPerCollateralRate(exact: string): string {
  const [whole, fraction = ''] = exact.split('.')
  if (/^0*$/.test(fraction)) return BigInt(whole).toLocaleString(GROUP_LOCALE)
  const cents = BigInt(whole + fraction.padEnd(2, '0').slice(0, 2))
  const up = /[1-9]/.test(fraction.slice(2)) ? cents + 1n : cents
  const decimals = (up % 100n).toString().padStart(2, '0')
  return `${(up / 100n).toLocaleString(GROUP_LOCALE)}.${decimals}`
}
