// Decimal text grouped for reading, with no imports, so pure modules such as `lenderTerms.ts` (which
// Node scripts import) can use it. `format.ts` re-exports it for the app.
export const GROUP_LOCALE = 'en-US'

/** A whole part grouped in thousands, and a fraction with its trailing zeros dropped. */
export function formatDecimalParts(whole: bigint, frac: string, negative = false): string {
  const wholeStr = whole.toLocaleString(GROUP_LOCALE)
  const fracStr = frac.replace(/0+$/, '')
  const out = fracStr ? `${wholeStr}.${fracStr}` : wholeStr
  return negative ? `-${out}` : out
}

/** An exact decimal such as `unitsToDecimal` writes, grouped: `'6200.5'` → `'6,200.5'`. */
export function groupDecimalText(text: string): string {
  const [whole, fraction = ''] = text.split('.')
  return formatDecimalParts(BigInt(whole), fraction)
}
