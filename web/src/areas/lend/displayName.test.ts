import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  displayNameError,
  nameFieldError,
  REFUSED_NAME_CODE_POINTS,
  shownName,
} from './displayName'

// Written as code points: as characters, they would hide in the source. The indexer pins the same
// twelve (`REFUSED_NAME_CHARS` in crates/indexer/src/api/directory/handlers.rs).
const REFUSED = [
  0x200b, // zero-width space
  0x202a, // left-to-right embedding
  0x202b, // right-to-left embedding
  0x202c, // pop directional formatting
  0x202d, // left-to-right override
  0x202e, // right-to-left override
  0x2060, // word joiner
  0x2066, // left-to-right isolate
  0x2067, // right-to-left isolate
  0x2068, // first strong isolate
  0x2069, // pop directional isolate
  0xfeff, // zero-width no-break space (byte-order mark)
]
const INVISIBLE_MESSAGE = 'Remove the invisible or direction-changing characters from the name.'
const char = String.fromCodePoint
// The General Punctuation block, where the bidirectional controls and the zero-width characters
// live, and U+FEFF.
const SWEPT = [...Array.from({ length: 0x70 }, (_, i) => 0x2000 + i), 0xfeff]
// Zero-width joiner and non-joiner, which emoji sequences and Persian need.
const [ZWNJ, ZWJ] = [char(0x200c), char(0x200d)]

describe('displayNameError', () => {
  it('refuses what the indexer refuses, and nothing else', () => {
    expect(displayNameError('Acme Capital')).toBeNull()
    expect(displayNameError('')).toBe('A name has 1 to 64 characters.')
    expect(displayNameError('a'.repeat(65))).toBe('A name has 1 to 64 characters.')
    expect(displayNameError(' Acme')).toBe('A name cannot start or end with a space.')
    expect(displayNameError('Ac\u0007me')).toBe('A name cannot contain control characters.')
  })

  it('refuses each bidirectional control and zero-width character, and no other', () => {
    // F11: U+202E shows "evil" as "live"; U+200B hides a character.
    expect(REFUSED_NAME_CODE_POINTS).toEqual(REFUSED)
    const refused = SWEPT.filter(codePoint => displayNameError(`a${char(codePoint)}b`) !== null)
    expect(refused).toEqual(REFUSED)
    for (const codePoint of REFUSED) {
      expect(displayNameError(`a${char(codePoint)}b`)).toBe(INVISIBLE_MESSAGE)
      expect(displayNameError(char(codePoint))).toBe(INVISIBLE_MESSAGE)
    }
    expect(displayNameError(`${char(0x202e)}evil`)).toBe(INVISIBLE_MESSAGE)
  })

  it('accepts the joiners in an emoji sequence and in Persian', () => {
    // 👩‍💻: woman, ZWJ, laptop.
    expect(displayNameError(`Dev ${char(0x1f469)}${ZWJ}${char(0x1f4bb)}`)).toBeNull()
    // می‌خواهم ("I want"): the ZWNJ keeps the prefix می apart from the verb.
    expect(displayNameError(`می${ZWNJ}خواهم`)).toBeNull()
  })
})

describe('nameFieldError', () => {
  it('says nothing at an empty field nobody typed in', () => {
    expect(nameFieldError('', false)).toBeNull()
  })

  it('asks for a name once the field was cleared', () => {
    // F12: clearing the name disabled "Sign and publish" with no message at the field.
    expect(nameFieldError('', true)).toBe('Enter a name for the directory.')
  })

  it('says why the indexer would refuse a name typed', () => {
    expect(nameFieldError('Acme Capital', true)).toBeNull()
    expect(nameFieldError('Acme ', true)).toBe('A name cannot start or end with a space.')
    expect(nameFieldError('a'.repeat(65), false)).toBe('A name has 1 to 64 characters.')
    expect(nameFieldError(`Battle${char(0x200b)}Test`, true)).toBe(INVISIBLE_MESSAGE)
  })
})

describe('shownName', () => {
  it('removes the refused characters from a name in the directory, and no other', () => {
    // An entry published before the rule: it shows "evil", not "live".
    expect(shownName(`${char(0x202e)}evil`)).toBe('evil')
    expect(shownName(`Battle${char(0x200b)}Test`)).toBe('BattleTest')
    for (const codePoint of SWEPT) {
      const name = `a${char(codePoint)}b`
      expect(shownName(name)).toBe(REFUSED.includes(codePoint) ? 'ab' : name)
    }
  })

  it('keeps the joiners, Cyrillic and emoji', () => {
    const name = `Привіт ${char(0x1f469)}${ZWJ}${char(0x1f4bb)} می${ZWNJ}خواهم`
    expect(shownName(name)).toBe(name)
  })

  it('shows no name when nothing visible is left', () => {
    expect(shownName(undefined)).toBeUndefined()
    expect(shownName(char(0x200b))).toBeUndefined()
    expect(shownName(`${char(0xfeff)} ${char(0x2060)}`)).toBeUndefined()
  })

  it('drops the space a removed character leaves at an edge', () => {
    expect(shownName(`${char(0x200b)} Acme ${char(0x200b)}`)).toBe('Acme')
  })
})

describe('directory names', () => {
  const SRC = path.resolve(import.meta.dirname, '../..')

  it('are shown through shownName wherever the app reads one', () => {
    // A name is read from an entry as `.display_name`; the signature check reads it whole
    // (`privateLending/directory.ts` destructures it), and every other read is for showing it.
    const files = fs
      .readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter(name => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    expect(files.length).toBeGreaterThan(50)

    const reads = files.flatMap(file =>
      fs
        .readFileSync(path.join(SRC, file), 'utf8')
        .split('\n')
        .flatMap((line, index) => (/\.display_name\b/.test(line) ? [{ file, index, line }] : [])),
    )
    expect(reads.length).toBeGreaterThan(10)
    expect(reads.filter(({ line }) => !line.includes('shownName('))).toEqual([])
  })
})
