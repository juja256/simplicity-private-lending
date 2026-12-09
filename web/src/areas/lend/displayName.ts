// The directory's display-name rule, which the console's terms and profile pages check before a
// name is signed, and how the app shows a name the directory serves (`shownName`).

/** The indexer's limit on a directory display name, in Unicode scalar values. */
export const MAX_DISPLAY_NAME_CHARS = 64

// Rust's `str::trim` strips `char::is_whitespace`, the Unicode White_Space property.
const EDGE_WHITESPACE = /^\p{White_Space}|\p{White_Space}$/u
// Rust's `char::is_control`: the Cc category.
const CONTROL_CHARACTER = /\p{Cc}/u
// A lone surrogate is not text: it cannot be sent as UTF-8.
const LONE_SURROGATE = /\p{Cs}/u

/**
 * The characters a name may not contain, because they reorder or hide what it shows: the zero-width
 * space (U+200B), the bidirectional embeddings and overrides (U+202A to U+202E; U+202E shows "evil"
 * as "live"), the word joiner (U+2060), the bidirectional isolates (U+2066 to U+2069) and the
 * zero-width no-break space (U+FEFF). The zero-width non-joiner and joiner (U+200C, U+200D) stay:
 * Persian and emoji sequences need them. The indexer refuses the same list (`REFUSED_NAME_CHARS`
 * in crates/indexer/src/api/directory/handlers.rs).
 */
export const REFUSED_NAME_CODE_POINTS: readonly number[] = [
  0x200b, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2060, 0x2066, 0x2067, 0x2068, 0x2069, 0xfeff,
]

const REFUSED = new Set(REFUSED_NAME_CODE_POINTS)
const isRefused = (char: string) => REFUSED.has(char.codePointAt(0)!)

/**
 * Why the indexer would refuse a display name (`validate_display_name`: 1 to 64 characters, no
 * leading or trailing whitespace, no control characters, none of `REFUSED_NAME_CODE_POINTS`), or
 * null if it accepts it.
 */
export function displayNameError(name: string): string | null {
  if (LONE_SURROGATE.test(name)) return 'The name contains an invalid character.'
  const chars = [...name]
  if (chars.length === 0 || chars.length > MAX_DISPLAY_NAME_CHARS) {
    return `A name has 1 to ${MAX_DISPLAY_NAME_CHARS} characters.`
  }
  if (EDGE_WHITESPACE.test(name)) return 'A name cannot start or end with a space.'
  if (CONTROL_CHARACTER.test(name)) return 'A name cannot contain control characters.'
  if (chars.some(isRefused)) {
    return 'Remove the invisible or direction-changing characters from the name.'
  }
  return null
}

/**
 * The message at Profile's name field: none at an empty field nobody typed in, a request for a
 * name once it was `edited` and is empty (cleared), and otherwise why the indexer would refuse it.
 */
export function nameFieldError(name: string, edited: boolean): string | null {
  if (name === '') return edited ? 'Enter a name for the directory.' : null
  return displayNameError(name)
}

/**
 * A directory entry's name as the app shows it, wherever it shows one: without the characters
 * `REFUSED_NAME_CODE_POINTS` lists, which an entry published before the rule can still hold, and
 * without the spaces their removal leaves at its ends. Undefined when nothing visible is left, so
 * the name is shown as missing. The signature check reads the entry's name as it is, never this.
 */
export function shownName(name: string | undefined): string | undefined {
  if (name === undefined) return undefined
  const shown = [...name]
    .filter(char => !isRefused(char))
    .join('')
    .trim()
  return shown === '' ? undefined : shown
}
