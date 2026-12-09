// Where a text holds a unit, so that a view keeps each unit on one line (battle-test F12): on a
// phone, "0.00002 tL-BTC" broke at the hyphen inside its unit. The writers join a figure and its
// unit with a plain space and write the unit as it is: a no-break space or a non-breaking hyphen
// in their strings would leak into tests, parsers and copied text. The views keep the units whole
// instead (`UnitText`), with these runs.

/** A piece of a text: words, or a unit with the figure before it and its space ('' for none). */
export type UnitRun =
  | { kind: 'text'; text: string }
  | { kind: 'unit'; figure: string; unit: string }

/**
 * A word or a percent sign, with the figure and the space before it if there is one, standing
 * alone: not inside a word, a key or a figure. Whether the word is a unit is `isUnit`'s call.
 */
const FIGURE_AND_WORD =
  /(?<![\p{L}\p{N}.,-])(\p{N}[\p{N},]*(?:\.\p{N}+)? )?(%|\p{L}[\p{L}\p{N}]*(?:-[\p{L}\p{N}]+)*)(?![\p{L}\p{N}-])/gu

/**
 * Whether a word written after a figure is its unit: a percent sign, an asset's symbol (it has a
 * capital after its first letter, as TEST, USDt, L-BTC and tLsats do) or a count of sats. Words
 * such as "days", or a month's name in a date, are not.
 */
function isUnit(word: string): boolean {
  return word === '%' || /\p{Lu}/u.test(word.slice(1)) || word.endsWith('sats')
}

/**
 * `text` cut into its units, each with the figure written before it, and the words between. A
 * unit written alone is cut out only when it has a hyphen, the one place it can break. The runs
 * hold every character of `text`, in order.
 */
export function unitRuns(text: string): UnitRun[] {
  const runs: UnitRun[] = []
  let rest = 0
  for (const match of text.matchAll(FIGURE_AND_WORD)) {
    const [whole, figure = '', word] = match
    const isRun = isUnit(word) && (figure !== '' || word.includes('-'))
    if (!isRun) continue
    if (match.index > rest) runs.push({ kind: 'text', text: text.slice(rest, match.index) })
    runs.push({ kind: 'unit', figure, unit: word })
    rest = match.index + whole.length
  }
  if (rest < text.length) runs.push({ kind: 'text', text: text.slice(rest) })
  return runs
}
